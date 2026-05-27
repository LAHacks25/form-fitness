---
phase: 05-browser-based-camera-capture
plan: "01"
subsystem: backend/websocket
tags: [flask-sock, websocket, pose-estimation, auth, per-connection-state]
dependency_graph:
  requires: []
  provides:
    - "/api/pose WebSocket endpoint (binary JPEG → keypoints + metrics JSON)"
    - "flask-sock Sock singleton in extensions.py"
    - "app.movenet_module exposed on Flask app for per-connection Perceiver"
  affects:
    - "backend/app/__init__.py (create_app wiring)"
    - "backend/app/extensions.py (new Sock singleton)"
    - "backend/app/blueprints/pose_ws.py (new WS handler)"
tech_stack:
  added:
    - "flask-sock==0.7.0 (Miguel Grinberg; PyPI established; pre-audited [OK])"
    - "simple-websocket==1.1.0 (transitive dep — auto-installed)"
    - "wsproto==1.3.2 (transitive dep — auto-installed)"
  patterns:
    - "Sock extension singleton + init_app() pattern (mirrors bcrypt/login_manager)"
    - "Manual current_user.is_authenticated gate (NOT @login_required — avoids 302 breaking WS upgrade)"
    - "Per-connection Perciever(current_app.movenet_module) for keypoint isolation"
    - "8-byte LE frame-id header (D-09 wire protocol)"
key_files:
  created:
    - backend/app/blueprints/pose_ws.py
  modified:
    - backend/requirements.txt
    - backend/app/extensions.py
    - backend/app/__init__.py
decisions:
  - "app.perceiver kept until Plan 03 (Wave 2) — camera_bp still references it; removing it now would break old path before Plan 03 tears it down"
  - "WS connect message shape: JSON first message {\"exercise\": \"pushups\"} (D-05 discretion)"
  - "Reply JSON keys: frame_id, keypoints (17×3 list), grade, reps, good_reps, server_ms"
  - "SOCK_SERVER_OPTIONS max_message_size=8MB (T-05-03 DoS cap, Pitfall 3)"
metrics:
  duration: "~12 minutes"
  completed: "2026-05-27"
  tasks_completed: 3
  tasks_total: 3
  files_created: 1
  files_modified: 3
---

# Phase 5 Plan 01: WebSocket Pose Endpoint Summary

**One-liner:** flask-sock WS handler at /api/pose with manual auth gate, per-connection Perceiver isolation, and 8-byte LE frame-id binary protocol echoing keypoints + rep metrics.

## What Was Built

Added the server-side WebSocket pose endpoint that replaces the MJPEG/SSE acquisition path (backend half of SC-2 and SC-4). The browser will send binary JPEG frames (8-byte LE frame-id header + JPEG bytes) over `/api/pose`; the backend decodes, runs MoveNet via a per-connection Perceiver, runs `exercise.process()`, and replies with JSON keypoints + metrics.

**This plan adds the WS route WITHOUT removing the old OpenCV/MJPEG/SSE path** (Plan 03 removes it). This keeps the intermediate state runnable.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Install flask-sock and add Sock extension singleton | 3801e6b | backend/requirements.txt, backend/app/extensions.py |
| 2 | Create /api/pose WebSocket handler (pose_ws.py) | 57a44d3 | backend/app/blueprints/pose_ws.py |
| 3 | Wire sock + pose_ws into create_app and expose movenet_module | 8f85f67 | backend/app/__init__.py |

## Wire Protocol (D-09) — For Plan 02 (Frontend) to Consume

**Inbound (browser → server):**
- First message: JSON text `{"exercise": "pushups"}` (or "legraise", "shoulderpress")
- Subsequent messages: binary — 8-byte little-endian frame-id + JPEG bytes

**Outbound (server → browser) — success:**
```json
{
  "frame_id": 42,
  "keypoints": [[y, x, conf], ...],  // 17 keypoints, MoveNet normalized 0..1
  "grade": "GOOD",
  "reps": 3,
  "good_reps": 2,
  "server_ms": 18.5
}
```

**Outbound — error conditions:**
```json
{"error": "bad_init"}           // first message not valid JSON with "exercise"
{"error": "unknown_exercise"}   // exercise name not in exercise_map
{"frame_id": N, "error": "decode_failed"}  // cv2.imdecode returned None
```

## Key Decisions

### WS Connect Message Shape
- First message is JSON text: `{"exercise": "pushups"}`
- Timeout: 10 seconds (prevents hanging connections if client never sends init)
- On parse failure: send `{"error": "bad_init"}` and close

### app.perceiver Kept Until Plan 03
- The still-registered `camera_bp` (video_feed, exercise_data_stream, send_string) references `current_app.perceiver` and `current_app.camera_service`
- Removing them in Wave 1 would break those routes before Plan 03 tears them down
- The WS handler does NOT use `app.perceiver` — it builds its own per-connection Perceiver
- Decision: `app.perceiver` and `app.camera_service` are inert on the live WS path during Wave 1

### Per-Connection Perceiver Pattern
- `app.movenet_module` is now stored on `app` so `pose_ws.py` can access it via `current_app.movenet_module`
- Each WS connection instantiates `Perciever(current_app.movenet_module)` independently
- The TF Hub model (`movenet_module`) is read-only and safe to share; only the Perceiver wrapper (which stores mutable `self.keypoints`) is per-connection

## Security Mitigations Applied (from Threat Register)

| Threat | Mitigation | Verified |
|--------|-----------|---------|
| T-05-01 (EoP: unauthenticated WS) | `if not current_user.is_authenticated: ws.close(); return` | grep |
| T-05-02 (Info: shared Perceiver) | Per-connection `Perciever(current_app.movenet_module)` | grep |
| T-05-03 (DoS: oversized frame) | `SOCK_SERVER_OPTIONS = {'max_message_size': 8 * 1024 * 1024}` | grep |
| T-05-04 (Tampering: malformed JPEG) | `if bgr is None: ws.send(decode_failed); continue` | grep |
| T-05-SC (Supply chain) | flask-sock pre-audited [OK] in RESEARCH.md §Package Legitimacy Audit | n/a |

## Deviations from Plan

None — plan executed exactly as written.

The only apparent anomaly: the grep check `! grep -q "cvtColor"` returned "FAIL" but inspection showed `cvtColor` only appears in a comment explaining why it is NOT called before `exercise.process()`. The code path is correct (BGR passed directly to `exercise.process()`).

## Known Stubs

None — all data paths are wired. The WS handler returns real exercise data from `exercise.process()`.

## Threat Flags

No new threat surface beyond what is already in the plan's threat model.

## Self-Check: PASSED

- backend/app/blueprints/pose_ws.py: FOUND
- backend/app/extensions.py: FOUND (sock = Sock())
- backend/requirements.txt: FOUND (flask-sock==0.7.0)
- backend/app/__init__.py: FOUND (movenet_module, sock.init_app, pose_ws import)
- Commits: 3801e6b (Task 1), 57a44d3 (Task 2), 8f85f67 (Task 3): all verified in git log
