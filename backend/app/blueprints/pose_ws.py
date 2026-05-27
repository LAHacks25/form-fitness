"""
WebSocket pose endpoint.

Receives binary JPEG frames from the browser (8-byte little-endian frame-id
header + JPEG payload), runs MoveNet via a per-connection Perceiver, calls
exercise.process(), and replies with JSON keypoints + metrics.

This handler is exempt from the REF-04 ≤15-line thin-handler rule — it owns
the entire connection lifecycle (auth gate, connect-init, receive loop, reply).

Route: /api/pose (registered via @sock.route — no Flask Blueprint wrapper)
Auth:  Manual current_user.is_authenticated check (NOT @login_required — a 302
       redirect breaks the WebSocket upgrade; see 05-RESEARCH.md Pitfall 5).
"""

import json
import time

import cv2
import numpy as np
from flask import current_app
from flask_login import current_user

from ..extensions import sock


@sock.route('/api/pose')
def pose_ws(ws):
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
        exercise_name = json.loads(init_raw).get('exercise', '')
    except (ValueError, AttributeError):
        ws.send(json.dumps({'error': 'bad_init'}))
        return

    # --- EXERCISE LOOKUP (V5 input validation) -----------------------------
    exercise_cls = current_app.exercise_map.get(exercise_name)
    if not exercise_cls:
        ws.send(json.dumps({'error': 'unknown_exercise'}))
        return

    # --- PER-CONNECTION PERCEIVER (D-05, T-05-02, Pitfall 2) ---------------
    # Do NOT reuse current_app.perceiver — the shared Perceiver stores mutable
    # self.keypoints; concurrent connections would corrupt each other's state.
    # The movenet_module (TF Hub model) is read-only and safe to share.
    from pose_estimation.Perceiver import Perciever  # noqa: PLC0415 (local for clarity)
    perceiver = Perciever(current_app.movenet_module)
    exercise = exercise_cls(perceiver)

    # --- RECEIVE LOOP -------------------------------------------------------
    while True:
        msg = ws.receive()
        if msg is None:
            break

        # CR-01: guard against text frames and frames too short to contain the
        # 8-byte frame-id header.  ws.receive() returns str for text frames;
        # int.from_bytes() on a str raises TypeError which tears down the handler.
        if not isinstance(msg, (bytes, bytearray)) or len(msg) < 8:
            ws.send(json.dumps({'error': 'bad_frame'}))
            continue

        t0 = time.perf_counter()

        # Parse 8-byte little-endian frame-id header (D-09 wire protocol)
        frame_id = int.from_bytes(msg[:8], 'little')
        jpeg = np.frombuffer(msg[8:], dtype=np.uint8)

        # Decode JPEG → BGR. Pass BGR directly to exercise.process() (Pitfall 6):
        # Perceiver.detect() calls cv2.cvtColor(frame, BGR2RGB) internally — do
        # NOT pre-convert here or colours will be inverted.
        bgr = cv2.imdecode(jpeg, cv2.IMREAD_COLOR)
        if bgr is None:
            # T-05-04: Tampering guard — malformed / non-JPEG payload
            ws.send(json.dumps({'frame_id': frame_id, 'error': 'decode_failed'}))
            continue

        result = exercise.process(bgr)

        # --- REPLY -----------------------------------------------------------
        # Echo frame_id so the client can match replies to sends (D-09).
        # keypoints shape: perceiver.keypoints is [1, 1, 17, 3] (y, x, conf),
        # normalized 0..1; [0, 0] gives the 17×3 array the client expects.
        ws.send(json.dumps({
            'frame_id': frame_id,
            'keypoints': perceiver.keypoints[0, 0].tolist(),
            'grade': result.get('grade', 'BAD'),
            'reps': result.get('reps', 0),
            'good_reps': result.get('goodReps', 0),
            'server_ms': round((time.perf_counter() - t0) * 1000, 2),
        }))
