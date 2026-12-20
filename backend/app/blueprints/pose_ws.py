"""
WebSocket pose endpoint.

Receives binary JPEG frames from the browser (8-byte little-endian frame-id
header + JPEG payload), runs MoveNet via a per-connection Perceiver, calls
exercise.process(), and replies with JSON keypoints + metrics + coaching feedback.

Supports mid-stream JSON text frames `{"exercise": "..."}` to switch exercises
cleanly without dropping the WebSocket connection.

This handler is exempt from the REF-04 <=15-line thin-handler rule — it owns
the entire connection lifecycle (origin check, auth gate, connect-init,
receive loop, reply).

Route: /api/pose (registered on pose_ws_bp via @sock.route so every create_app()
       instance receives the route cleanly)
Auth:  Manual current_user.is_authenticated check (NOT @login_required — a 302
       redirect breaks the WebSocket upgrade; see 05-RESEARCH.md Pitfall 5).
"""

import json
import time

import cv2
import numpy as np
from flask import Blueprint, current_app, request
from flask_login import current_user

from ..extensions import sock


pose_ws_bp = Blueprint('pose_ws', __name__)


def _is_origin_allowed(origin: str, allowed_origins: list) -> bool:
    if not origin:
        return True
    if not allowed_origins or '*' in allowed_origins:
        return True
    return origin in allowed_origins


def pose_ws(ws):
    # --- ORIGIN CHECK ------------------------------------------------------
    origin = request.headers.get('Origin')
    allowed_origins = current_app.config.get('CORS_ORIGINS', [])
    if not _is_origin_allowed(origin, allowed_origins):
        ws.close(message='Forbidden origin')
        return

    # --- AUTH GATE (D-04, T-05-01) -----------------------------------------
    # @login_required would emit a 302 redirect that breaks the WS upgrade.
    # Manual check is the required pattern for WS routes (SEC-07 / Pitfall 5).
    if not current_user.is_authenticated:
        ws.close(message='Unauthorized')
        return

    # --- CONNECT-INIT (D-05) -----------------------------------------------
    # First message is JSON: {"exercise": "pushups"}
    # timeout=10 prevents the connection from hanging indefinitely if the client
    # never sends the init message.
    init_raw = ws.receive(timeout=10)
    if not init_raw:
        return
    try:
        init_payload = json.loads(init_raw)
        exercise_name = init_payload.get('exercise', '') if isinstance(init_payload, dict) else ''
    except (ValueError, AttributeError):
        ws.send(json.dumps({'error': 'bad_init'}))
        return

    # --- EXERCISE LOOKUP (V5 input validation) -----------------------------
    exercise_cls = current_app.exercise_map.get(exercise_name)
    if not exercise_cls:
        ws.send(json.dumps({'error': 'unknown_exercise'}))
        return

    # --- PER-CONNECTION PERCEIVER (D-05, T-05-02, Pitfall 2) ---------------
    # Do NOT reuse a shared Perceiver — mutable self.keypoints would corrupt
    # concurrent connections. The movenet_module (TF Hub model) is read-only.
    from pose_estimation.Perceiver import Perciever  # noqa: PLC0415
    perceiver = Perciever(current_app.movenet_module)
    exercise = exercise_cls(perceiver)

    # --- RECEIVE LOOP -------------------------------------------------------
    while True:
        msg = ws.receive()
        if msg is None:
            break

        # Support mid-stream JSON control frames to switch exercises cleanly
        if isinstance(msg, str):
            try:
                ctrl = json.loads(msg)
            except ValueError:
                ws.send(json.dumps({'error': 'bad_frame'}))
                continue
            if isinstance(ctrl, dict) and 'exercise' in ctrl:
                new_name = ctrl.get('exercise', '')
                new_cls = current_app.exercise_map.get(new_name)
                if not new_cls:
                    ws.send(json.dumps({'error': 'unknown_exercise'}))
                    continue
                exercise_name = new_name
                exercise = new_cls(perceiver)
                ws.send(json.dumps({'status': 'exercise_switched', 'exercise': exercise_name}))
                continue
            ws.send(json.dumps({'error': 'bad_frame'}))
            continue

        # CR-01: guard against frames too short to contain the 8-byte frame-id header.
        if not isinstance(msg, (bytes, bytearray)) or len(msg) < 8:
            ws.send(json.dumps({'error': 'bad_frame'}))
            continue

        t0 = time.perf_counter()

        # Parse 8-byte little-endian frame-id header (D-09 wire protocol)
        frame_id = int.from_bytes(msg[:8], 'little')
        jpeg = np.frombuffer(msg[8:], dtype=np.uint8)

        # Decode JPEG -> BGR. Pass BGR directly to exercise.process() (Pitfall 6):
        # Perceiver.detect() calls cv2.cvtColor(frame, BGR2RGB) internally.
        bgr = cv2.imdecode(jpeg, cv2.IMREAD_COLOR)
        if bgr is None:
            # T-05-04: Tampering guard — malformed / non-JPEG payload
            ws.send(json.dumps({'frame_id': frame_id, 'error': 'decode_failed'}))
            continue

        try:
            result = exercise.process(bgr)
        except Exception:
            ws.send(json.dumps({'frame_id': frame_id, 'error': 'process_failed'}))
            continue

        # --- REPLY -----------------------------------------------------------
        # Echo frame_id so the client can match replies to sends (D-09).
        # keypoints shape: perceiver.keypoints is [1, 1, 17, 3] (y, x, conf),
        # normalized 0..1; [0, 0] gives the 17x3 array the client expects.
        keypoints_out = (
            perceiver.keypoints[0, 0].tolist()
            if perceiver.keypoints is not None
            else []
        )
        ws.send(json.dumps({
            'frame_id': frame_id,
            'keypoints': keypoints_out,
            'grade': result.get('grade', 'BAD'),
            'reps': result.get('reps', 0),
            'good_reps': result.get('goodReps', 0),
            'feedback': result.get('feedback', getattr(exercise, 'feedback', '')),
            'server_ms': round((time.perf_counter() - t0) * 1000, 2),
        }))


sock.route('/api/pose', bp=pose_ws_bp)(pose_ws)


def register_pose_ws(app, sock_ext=None):
    """Register the /api/pose WebSocket blueprint on `app`.

    Using a Blueprint ensures every create_app() instance receives the /api/pose
    route (fixing flask-sock's single-app decorator attachment pitfall).
    """
    app.register_blueprint(pose_ws_bp)
