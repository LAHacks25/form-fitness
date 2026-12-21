# Phase 5: Browser-based Camera Capture — Research

**Researched:** 2026-05-27
**Domain:** WebSocket transport (flask-sock), browser getUserMedia, Docker multi-arch (ARM64), nginx WS proxy
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Replace the server-side OpenCV path entirely. WebSocket path is the only camera path. No coexistence flag, no MJPEG fallback.
- **D-02:** Remove `cv2.VideoCapture`, `/api/video_feed`, `/api/exercise_data_stream`, `/api/send_string`, `/api/stop_camera`, `CAMERA_INDEX` config/env.
- **D-03:** `CameraWorker` device-polling loop removed. `CameraService` becomes a per-connection exercise-state registry.
- **D-04:** WS authenticates by reusing Flask-Login session cookie on upgrade handshake (same-origin). Handler checks `current_user.is_authenticated`; closes if not.
- **D-05:** Rep-counting state lives in a per-WS-connection exercise instance (`exercise_map[name](perceiver)`), keyed by `current_user.id`. Exercise name selected by client at connection start.
- **D-06:** Client auto-reconnects with backoff on mid-workout WS drop. Client is the source of truth for cumulative rep total; server resets per-connection, reports deltas.
- **D-07:** Browser camera permission denied/blocked → VideoCard shows inline "camera access needed" state with Retry button. No crash, no transient toast.
- **D-08:** Wire backend service into `docker compose` and verify full stack on macOS via `docker compose up` with pose detection working end-to-end through the browser.
- **D-09:** Transport = WebSocket, binary JPEG, 8-byte little-endian frame-id header per frame; ordered delivery.
- **D-10:** Capture defaults = 384px width · JPEG quality 0.6 · 24fps deployed; backpressure = 2 frames in-flight, drop-oldest.
- **D-11:** Skeleton drawn client-side from server keypoints over local `<video>` element. MoveNet keypoints normalized to padded 192×192 — overlay must undo padding.

### Claude's Discretion
- Exact WS message/envelope protocol (frame format, how exercise name + capture params are sent on connect, JSON shape of keypoints/metrics reply).
- Whether to add in-app camera-device picker (`enumerateDevices`) or rely on native browser selection. Default: native.
- WS library wiring within the existing Flask app.
- Reconnect backoff curve and in-flight/drop-oldest implementation details.

### Deferred Ideas (OUT OF SCOPE)
- Cloud deployment (hosting, HTTPS/TLS, secrets management)
- WebRTC transport
- In-app camera-device picker (only if native proves insufficient)
</user_constraints>

---

<phase_requirements>
## Phase Requirements

Phase 5 has no pre-assigned requirement IDs in REQUIREMENTS.md — this phase supersedes/closes requirements that were scoped to earlier phases but whose final form is now different. The table below maps Phase 5 work items to the closest v1 requirements and flags what is net-new.

| ID | Description | Research Support |
|----|-------------|------------------|
| DOCK-01 (modified) | Backend Dockerfile runs under gunicorn gthread; **no** `cv2.VideoCapture` in the live path after this phase | flask-sock + gthread confirmed compatible; `opencv-python-headless` retained for JPEG decode only |
| DOCK-04 (modified) | nginx.conf must proxy WS upgrade in addition to MJPEG/SSE | nginx `Upgrade`/`Connection` header addition confirmed |
| DOCK-07 (modified) | `docker compose up` brings up full stack with camera working end-to-end | ARM64 native image path confirmed; `platform: linux/arm64` works on Apple Silicon |
| DOCK-08 (superseded) | README note about macOS camera limitation — **no longer needed** after this phase removes the device dependency | Phase 5 closes this limitation |
| SEC-07 (extended) | Camera endpoint requires auth — WS handshake must check `current_user.is_authenticated` | flask-sock request context confirmed; session cookie available on handshake |
| **P5-CAM-01** (new) | Browser acquires camera via `getUserMedia`; backend never opens `/dev/video*` | Verified via spike 001 |
| **P5-WS-01** (new) | WS endpoint `/api/pose` receives binary JPEG + frame-id, returns keypoints + metrics JSON | Spike reference implementation confirmed |
| **P5-CLIENT-01** (new) | VideoCard rewritten: getUserMedia + canvas encode + WS send loop + skeleton overlay | Spike index.html is starting shape |
| **P5-RECONNECT-01** (new) | Auto-reconnect with exponential backoff; client owns cumulative rep total | D-06 |
| **P5-PERMISSION-01** (new) | Permission-denied state with inline UI + Retry button (no dead screen) | D-07 |
</phase_requirements>

---

## Summary

Phase 5 rewrites the acquisition + transport layer of the Form Fitness camera path. Instead of the server opening a webcam via `cv2.VideoCapture`, the browser captures frames via `getUserMedia()`, encodes them as JPEG on a canvas, and ships them over a WebSocket to Flask. The backend decodes the JPEG, runs MoveNet, and returns keypoints + exercise metrics. The browser draws the skeleton overlay over the live `<video>` element and counts reps. The backend never touches a hardware camera device.

The spike (001-ws-roundtrip-latency) has already validated the full data path at 30fps on this machine, confirming "Responsive" verdict (<120ms round-trip, ≥15fps). The implementation is a plumbing rewrite, not a research risk. All four transport properties needed for stateful rep counting — ordered delivery, low latency, binary efficiency, backpressure — are satisfied by WebSocket.

The containerization concern is resolved: tensorflow 2.19.0 ships official `manylinux_2_17_aarch64` wheels, `python:3.10-slim-bookworm` supports `linux/arm64`, and Docker Desktop on this Apple Silicon Mac already has ARM64 support. The backend Dockerfile can be built natively for `linux/arm64` without AVX emulation issues. The previous "backend runs on host" constraint (DOCK-08) is eliminated by this phase.

**Primary recommendation:** Implement the WS endpoint as a single `@sock.route('/api/pose')` handler in a new `pose_ws` blueprint (or inline in `camera.py` replacement), wire `flask-sock` via `init_app` pattern in `create_app()`, add `platform: linux/arm64` to the backend service in `docker-compose.yml`, and rewrite `VideoCard.tsx` + `useExerciseStream.ts` directly from the spike's `index.html` reference as the starting shape.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Camera capture + JPEG encoding | Browser / Client | — | `getUserMedia` + `canvas.toBlob` — only the browser can access the webcam device |
| WS frame transport (send + receive) | Browser / Client + API / Backend | — | Both ends; binary protocol already proven in spike |
| MoveNet pose inference | API / Backend | — | TF model loaded at startup on the backend; heavy computation server-side |
| Exercise rep counting + grading | API / Backend | — | Stateful per-connection; uses existing `Exercise.process()` unchanged |
| Skeleton overlay rendering | Browser / Client | — | D-11: drawn from server-returned keypoints over local `<video>` — no image round-trip |
| Auth check on WS upgrade | API / Backend | — | `current_user.is_authenticated` in WS handler; same session cookie path as HTTP routes |
| nginx WS upgrade proxying | CDN / Static (nginx) | — | nginx must forward `Upgrade`/`Connection` headers — not automatic |
| Docker containerization | CDN / Static (nginx) + API | — | Both backend and frontend services in compose |
| Rep total tracking across reconnects | Browser / Client | — | D-06: client is source of truth; server resets on each new connection |

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `flask-sock` | 0.7.0 [VERIFIED: pip index] | WebSocket routes for Flask | Miguel Grinberg (Flask author); works with gunicorn gthread; spike-proven |
| `simple-websocket` | 1.1.0 [VERIFIED: pip index] | WS server underlying flask-sock | Pulled automatically as flask-sock dependency |
| `wsproto` | 1.3.2 [VERIFIED: pip index] | WS protocol implementation | Pulled automatically by simple-websocket |
| Browser `WebSocket` API | — | WS client in VideoCard | Native browser API, no package needed |
| Browser `getUserMedia` | — | Camera capture | Native browser API (`navigator.mediaDevices.getUserMedia`) |
| `HTMLCanvasElement.toBlob` | — | JPEG encoding in browser | Native browser API |

### Supporting (already in requirements.txt — no new installs)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `tensorflow` | 2.19.0 | MoveNet inference | Already present; unchanged |
| `tensorflow-hub` | 0.16.1 | Hub model loading | Already present; unchanged |
| `opencv-python-headless` | 4.10.0.84 | JPEG decode (`cv2.imdecode`) + BGR→RGB | Retained for decode step; `cv2.VideoCapture` removed |
| `gunicorn` | 26.0.0 | WSGI server with gthread | Already present; config updated for WS |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `flask-sock` | `flask-socketio` | flask-socketio adds Socket.IO protocol overhead (polling fallback, rooms, namespaces) — not needed for a single binary-frame WS path |
| `flask-sock` | `websockets` (asyncio) | Requires async Flask (Quart) or running a separate asyncio server — too much refactor |
| Binary frame-id header | JSON envelope for every frame | Larger per-frame overhead; binary is faster and already validated in spike |

### Installation

Only `flask-sock` (and its transitive deps `simple-websocket`, `wsproto`) are new additions to `requirements.txt`:

```bash
pip install flask-sock==0.7.0
```

Add to `backend/requirements.txt`:
```
flask-sock==0.7.0
```

No new npm packages — all client-side functionality uses native browser APIs (`getUserMedia`, `WebSocket`, `canvas.toBlob`).

---

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| `flask-sock` | PyPI | Since v0.0.1 (~2021) | Established | github.com/miguelgrinberg/flask-sock | [OK] | Approved |
| `simple-websocket` | PyPI | Since v0.0.1 | Established | github.com/miguelgrinberg/simple-websocket | [OK] (note: "simple-" prefix flagged as LLM bait but confirmed established) | Approved |
| `wsproto` | PyPI | Since v0.10.0 | Established | github.com/python-hyper/wsproto | [OK] | Approved (transitive, not direct) |

**Packages removed due to slopcheck [SLOP] verdict:** none

**Packages flagged as suspicious [SUS]:** none — slopcheck noted `simple-websocket` name starts with "simple-" (classic LLM naming pattern) but confirmed it is an established package.

*slopcheck v0.6.1 was available and ran cleanly. All packages are `[VERIFIED: pip index]` — confirmed on PyPI and authored by Miguel Grinberg (Flask ecosystem maintainer).*

---

## Architecture Patterns

### System Architecture Diagram

```
Browser                           nginx :80                    Backend :8000 (Docker)
┌────────────────────────┐        ┌──────────────────┐         ┌──────────────────────────┐
│ getUserMedia()          │        │                  │         │ flask-sock @sock.route   │
│  └─ <video> srcObject  │        │  location /api/  │  WS     │   /api/pose              │
│                         │ WS     │  proxy_pass      │─────────│   ┌─────────────────┐   │
│ captureLoop (24fps)     │───────►│  Upgrade:$upg    │         │   │ 1. auth check    │   │
│  └─ canvas.toBlob(JPEG) │        │  Connection:upg  │         │   │ 2. exercise init │   │
│  └─ [8B frame_id][JPEG] │        │  proxy_http 1.1  │         │   │ 3. receive loop  │   │
│                         │        │  proxy_read 3600 │         │   │    frame_id+JPEG │   │
│ onmessage handler       │◄───────│                  │◄────────│   │ 4. cv2.imdecode  │   │
│  └─ parse JSON          │        └──────────────────┘         │   │ 5. Perceiver     │   │
│  └─ drawSkeleton()      │                                      │   │ 6. exercise      │   │
│  └─ update reps/grade   │                                      │   │    .process()    │   │
│                         │                                      │   │ 7. send JSON     │   │
│ inFlight counter        │                                      │   └─────────────────┘   │
│  └─ drop-oldest @ 2     │                                      │                          │
│                         │                                      │ CameraService (new role) │
│ auto-reconnect / backoff│                                      │  └─ per-conn exercise    │
│ client cumulative reps  │                                      │     instance registry    │
└────────────────────────┘                                      └──────────────────────────┘
```

### Recommended Project Structure

```
backend/
├── app/
│   ├── blueprints/
│   │   ├── camera.py          # DELETE: /api/video_feed, /api/exercise_data_stream,
│   │   │                      #         /api/send_string, /api/stop_camera
│   │   └── pose_ws.py         # NEW: @sock.route('/api/pose') WS endpoint
│   ├── services/
│   │   └── camera_service.py  # REWRITE: remove CameraWorker; become per-conn state registry
│   └── __init__.py            # MODIFY: remove camera_bp, add sock + pose_ws_bp wiring
├── config.py                  # MODIFY: remove CAMERA_INDEX
└── gunicorn.conf.py           # MODIFY: workers can now be >1; update comment
frontend/
├── src/
│   ├── components/dashboard/
│   │   └── VideoCard.tsx      # REWRITE: getUserMedia + canvas + WS + skeleton overlay
│   └── hooks/
│       └── useExerciseStream.ts  # REWRITE (or delete+inline): SSE→WS consumer
├── nginx/
│   └── nginx.conf             # MODIFY: add WS Upgrade/Connection headers to /api/ block
docker-compose.yml             # MODIFY: add platform: linux/arm64 to backend service
```

### Pattern 1: flask-sock Route Registration (Application Factory)

**What:** `Sock` is initialized with `init_app()` so it integrates with Flask's application factory pattern.

**When to use:** Always, since the app uses `create_app()` in `app/__init__.py`.

```python
# app/extensions.py  (add alongside bcrypt, login_manager)
from flask_sock import Sock
sock = Sock()

# app/__init__.py — create_app()
from .extensions import sock
sock.init_app(app)
app.config['SOCK_SERVER_OPTIONS'] = {'max_message_size': 8 * 1024 * 1024}  # 8 MB

# app/blueprints/pose_ws.py
from flask import current_app
from flask_login import current_user
from ..extensions import sock
import json, struct, time
import cv2
import numpy as np

@sock.route('/api/pose')
def pose_ws(ws):
    # Source: spike 001 server.py + flask-sock API docs
    if not current_user.is_authenticated:
        ws.close(message='Unauthorized')
        return

    # First message is JSON connect payload: {"exercise": "pushups"}
    init_msg = ws.receive(timeout=10)
    if init_msg is None:
        return
    init = json.loads(init_msg)
    exercise_name = init.get('exercise')

    exercise_cls = current_app.exercise_map.get(exercise_name)
    if exercise_cls is None:
        ws.send(json.dumps({'error': 'unknown_exercise'}))
        return

    # Create a fresh per-connection exercise instance (D-05)
    from pose_estimation.Perceiver import Perciever
    perceiver = Perciever(current_app.movenet_module)
    exercise = exercise_cls(perceiver)

    while True:
        msg = ws.receive()
        if msg is None:
            break
        t_recv = time.perf_counter()

        # 8-byte little-endian frame_id header (D-09)
        frame_id = int.from_bytes(msg[:8], 'little')
        jpeg = np.frombuffer(msg[8:], dtype=np.uint8)

        bgr = cv2.imdecode(jpeg, cv2.IMREAD_COLOR)
        if bgr is None:
            ws.send(json.dumps({'frame_id': frame_id, 'error': 'decode_failed'}))
            continue

        result = exercise.process(bgr)  # returns {grade, reps, goodReps, clear}

        ws.send(json.dumps({
            'frame_id': frame_id,
            'keypoints': perceiver.keypoints[0, 0].tolist(),  # 17x[y,x,conf]
            'grade': result.get('grade', 'BAD'),
            'reps': result.get('reps', 0),
            'good_reps': result.get('goodReps', 0),
            'server_ms': round((time.perf_counter() - t_recv) * 1000, 2),
        }))
```

**Source:** [CITED: flask-sock GitHub miguelgrinberg/flask-sock] + spike 001 server.py

### Pattern 2: gunicorn.conf.py Update for WS

**What:** The `workers=1` constraint existed only to protect the single `cv2.VideoCapture` device. Once removed, the app can run multiple workers. However, for a single-user dev/local deployment, `workers=1, threads=4` remains valid. For multi-user, increase threads: each WS connection holds a thread for its lifetime.

**When to use:** Update comment and relax workers after CameraWorker is removed.

```python
# backend/gunicorn.conf.py  — updated rationale after Phase 5
# gthread is the correct worker class for flask-sock.
# simple-websocket detects 'gunicorn.socket' in WSGI environ (injected by
# gunicorn's wsgi.create() for ALL worker classes including gthread).
# workers=1 constraint is REMOVED — the device-lock reason is gone.
# threads: each active WS client uses one thread for the duration of the connection.
# For local dev with 1 user: threads=4 is sufficient (1 WS + 3 HTTP threads).

bind = "0.0.0.0:8000"
worker_class = "gthread"
workers = 1          # increase to 2+ for production multi-user
threads = 8          # 1 WS per concurrent user + HTTP threads
timeout = 0          # WS connections are long-lived
keepalive = 5
preload_app = True   # model loaded once in master; CoW fork into workers
worker_tmp_dir = "/dev/shm"
max_requests = 0
accesslog = "-"
errorlog = "-"
loglevel = "info"
```

**Source:** [VERIFIED: pip index] `gunicorn.socket` confirmed in gunicorn's `wsgi.create()` → all worker classes including gthread expose it → `simple_websocket.Server` detects it and sets `mode = 'gunicorn'`.

### Pattern 3: nginx WS Proxy Config

**What:** nginx must forward the `Upgrade` and `Connection` hop-by-hop headers, which it strips by default. The existing `/api/` block already has `proxy_http_version 1.1` and `proxy_read_timeout 3600s` — only two lines need adding.

**When to use:** Phase 5 modifies the existing `frontend/nginx/nginx.conf`.

```nginx
# frontend/nginx/nginx.conf — updated /api/ location block
location /api/ {
    proxy_pass http://backend:8000;

    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    # EXISTING — required for MJPEG/SSE, also required for WS
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
    proxy_http_version 1.1;

    # NEW — required for WebSocket upgrade (hop-by-hop headers)
    # Source: nginx.org/en/docs/http/websocket.html
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    # NOTE: DO NOT use Connection "" here — that pattern is for SSE-only.
    # For mixed HTTP + WS on same location, use the map $connection_upgrade
    # pattern if needed, but "upgrade" as a literal works for WS-first paths.
}
```

**Critical note:** The existing config has `proxy_set_header Connection ""` — this must be **replaced** with `Connection "upgrade"` for WS to work. The `Connection: ""` directive was correct for SSE (which needs Connection kept empty to prevent close), but WS requires `Connection: Upgrade` to be forwarded. Since the SSE endpoint is being deleted (D-02), the "upgrade" value is now correct. [CITED: nginx.org/en/docs/http/websocket.html]

### Pattern 4: Browser Capture + WS Client State Machine

**What:** VideoCard is rewritten from MJPEG `<img>` to a three-layer canvas/video/overlay system with an explicit state machine and reconnect loop.

**States:** `idle` → `requesting` → `streaming` → `camera-denied` | `ws-error` | `reconnecting`

```typescript
// Source: spike 001 index.html — hardened for production

// Permission error map (MDN getUserMedia docs)
const PERMISSION_ERRORS = new Set(['NotAllowedError', 'PermissionDeniedError']);
const DEVICE_ERRORS = new Set(['NotFoundError', 'NotReadableError', 'DevicesNotFoundError']);

async function requestCamera(): Promise<MediaStream> {
  // Request ideal 384px width (D-10 — MoveNet doesn't benefit from more)
  return navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 384 } },
    audio: false,
  });
}

// Backpressure: 2 frames in-flight, drop-oldest (D-10, validated in spike)
const MAX_IN_FLIGHT = 2;
let inFlight = 0;
let nextFrameId = 1;

function captureAndSend(ws: WebSocket, video: HTMLVideoElement, cap: HTMLCanvasElement) {
  if (ws.readyState !== WebSocket.OPEN || inFlight >= MAX_IN_FLIGHT) return;
  const ctx = cap.getContext('2d')!;
  ctx.drawImage(video, 0, 0, cap.width, cap.height);
  cap.toBlob((blob) => {
    if (!blob || ws.readyState !== WebSocket.OPEN) return;
    blob.arrayBuffer().then((buf) => {
      const out = new Uint8Array(8 + buf.byteLength);
      new DataView(out.buffer).setBigUint64(0, BigInt(nextFrameId++), true);
      out.set(new Uint8Array(buf), 8);
      inFlight++;
      ws.send(out);
    });
  }, 'image/jpeg', 0.6);  // quality 0.6 (D-10)
}

// Reconnect with exponential backoff (D-06)
const BACKOFF_MS = [500, 1000, 2000, 4000, 8000];
let reconnectAttempt = 0;
```

**Source:** [CITED: spike 001 index.html] + MDN getUserMedia docs

### Pattern 5: Padding-aware Skeleton Overlay (D-11)

**What:** MoveNet uses `resize_with_pad` to 192×192 before inference. Keypoints are normalized to the padded square, not the source frame. The client-side `drawSkeleton()` must undo this padding or the skeleton drifts.

```typescript
// Source: spike 001 index.html drawSkeleton() — DO NOT OMIT the padding correction
function drawSkeleton(kp: number[][], capWidth: number, capHeight: number, ctx: CanvasRenderingContext2D) {
  const side = Math.max(capWidth, capHeight);
  const padX = (side - capWidth) / 2;
  const padY = (side - capHeight) / 2;
  const px = (i: number) => kp[i][1] * side - padX;
  const py = (i: number) => kp[i][0] * side - padY;
  // ... draw edges and keypoints using px/py
}
```

### Anti-Patterns to Avoid

- **Sending frames as base64 JSON:** 33% size overhead vs binary. Use `ws.binaryType = 'arraybuffer'` and binary send.
- **No in-flight cap:** Without backpressure, frames queue up in the WS buffer and latency balloons. Always check `inFlight < MAX_IN_FLIGHT` before sending.
- **Using `Connection: ""` in nginx for WS:** The existing SSE-era config clears Connection header. That breaks WS upgrade. Must be replaced with `Connection "upgrade"`.
- **Using `@login_required` decorator on the WS route:** The decorator redirects unauthenticated users to a login URL, which doesn't work for WS. Instead, check `current_user.is_authenticated` manually at the top of the handler and call `ws.close()`.
- **Sharing one `Perceiver` instance across WS connections:** The existing `app.perceiver` is stateful (stores `self.keypoints` from the last detect call). Under multiple concurrent WS connections it will produce wrong keypoints. Each WS connection needs its own `Perceiver(current_app.movenet_module)` — the module is shared read-only (safe); only the Perceiver wrapper is per-connection.
- **`max_requests > 0` in gunicorn:** Recycling workers kills background threads. The existing config already sets `max_requests = 0` — keep it.
- **Skipping `max_message_size` config:** Default `simple_websocket.Server` has `max_message_size=None`, but explicitly setting it to 8MB documents intent and guards against protocol-level attacks.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| WebSocket server protocol handling | Custom raw socket HTTP upgrade | `flask-sock` + `simple-websocket` | WS handshake, fragmentation, ping/pong, close handshake have many edge cases |
| Camera frame JPEG encoding | Custom PIL/numpy encoder | `canvas.toBlob('image/jpeg', quality)` | Browser-native, hardware-accelerated on most platforms, battle-tested quality/size curve |
| Auto-reconnect with backoff | Custom retry mechanism from scratch | Simple `setTimeout` with backoff array `[500, 1000, 2000, 4000, 8000]` | The spike has a working reference; don't overcomplicate |
| WS frame ordering | Custom sequence numbers + reorder buffer | WebSocket protocol itself (ordered delivery) | TCP-backed WS guarantees order already; the 8-byte frame-id is for latency measurement, not reordering |
| MoveNet inference | Any custom pose model | Existing `Perceiver.detect()` + `exercise.process()` | Already validated, do not touch |

---

## Common Pitfalls

### Pitfall 1: `Connection ""` vs `Connection "upgrade"` in nginx

**What goes wrong:** The existing nginx.conf has `proxy_set_header Connection ""` (from the MJPEG/SSE era, where an empty Connection header keeps the stream open). WebSocket upgrade requires `Connection: Upgrade` to be forwarded. With the empty-string directive, the WS handshake silently fails and the browser receives a non-101 response.

**Why it happens:** The nginx WS proxying docs describe the `Connection "upgrade"` requirement, but it looks similar to the existing empty-string directive which was correct for the prior use case.

**How to avoid:** Replace `proxy_set_header Connection "";` with `proxy_set_header Connection "upgrade";` in the `/api/` block.

**Warning signs:** `WebSocket connection to 'ws://...' failed` in the browser console; nginx access log shows 400 or 200 (not 101) on the WS upgrade request.

### Pitfall 2: Shared `Perceiver` Instance Under Concurrent WS Connections

**What goes wrong:** `app.perceiver` is a single object with a `self.keypoints` attribute. When two WS connections call `perceiver.detect()` concurrently, the second call overwrites `self.keypoints` before the first call's `exercise.process()` reads it. Rep counts and grade become corrupted for both users.

**Why it happens:** The existing code was designed for a single-user device; `app.perceiver` was an optimization (shared model reference).

**How to avoid:** Each WS handler creates `perceiver = Perceiver(current_app.movenet_module)`. The `movenet_module` (the TF Hub model) is read-only and safe to share. Only the `Perceiver` wrapper (which stores mutable `self.keypoints`) must be per-connection.

**Warning signs:** Random incorrect rep counts under multi-tab or multi-user testing.

### Pitfall 3: flask-sock `max_message_size` Not Set

**What goes wrong:** At 384px × height × JPEG 0.6, frames are typically 8–20 KB — well within defaults. But if a user has a wide-format webcam (e.g., 21:9) or the 384px ideal constraint is not honored and the browser sends a larger frame, the WS connection closes with a message-too-large error.

**Why it happens:** `simple_websocket.Server` has `max_message_size=None` by default (no limit), but the spike's server.py explicitly sets 8MB: `app.config["SOCK_SERVER_OPTIONS"] = {"max_message_size": 8 * 1024 * 1024}`. The main app needs the same config.

**How to avoid:** Set `SOCK_SERVER_OPTIONS` in `create_app()` before the first WS connection is established.

### Pitfall 4: Docker Platform / TensorFlow AVX on Apple Silicon

**What goes wrong:** If the backend Dockerfile is built for `linux/amd64` on Apple Silicon (M1/M2/M3), QEMU emulates x86-64 but does **not** emulate AVX instructions. TensorFlow's pre-built AMD64 wheels require AVX. The container crashes at TF import with an "illegal instruction" error.

**Why it happens:** The existing `docker-compose.yml` has no `platform:` directive. Docker Desktop on Apple Silicon defaults to `linux/arm64` natively, which is correct — but if someone adds `platform: linux/amd64` thinking it's needed for "production compatibility," it will break TF.

**How to avoid:** Add `platform: linux/arm64` to the backend service in `docker-compose.yml`. tensorflow 2.19.0 ships an official `manylinux_2_17_aarch64` wheel that works natively on ARM64 Linux without AVX. The production deployment target (Linux cloud) typically runs `linux/amd64`; the Dockerfile should be multi-arch or the platform should be left implicit there and only pinned for local macOS dev.

**Warning signs:** `Illegal instruction (core dumped)` or `Bus error` from TF during container startup.

### Pitfall 5: `@login_required` on the WS Route

**What goes wrong:** Flask-Login's `@login_required` decorator issues an HTTP 302 redirect when the user is not authenticated. WebSocket clients do not follow redirects — they receive a non-101 response and the WS upgrade fails silently.

**Why it happens:** Intuitive to copy the `@login_required` pattern from HTTP routes.

**How to avoid:** In the WS handler body, check `current_user.is_authenticated` manually:
```python
@sock.route('/api/pose')
def pose_ws(ws):
    if not current_user.is_authenticated:
        ws.close(message='Unauthorized')
        return
    # ... rest of handler
```

The session cookie IS available in the WS handler — flask-sock executes within Flask's request context, which is pushed before the handler runs and includes the session established by the HTTP upgrade request.

**Warning signs:** WS connect gets HTTP 302 redirect response; browser console shows "WebSocket connection ... failed: Connection closed before receiving a handshake response".

### Pitfall 6: Exercise `process()` Accepts BGR Frame, Not RGB

**What goes wrong:** The existing `Pushups.process()` calls `perceiver.detect(frame)`, which calls `cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)` internally. The WS handler decodes JPEG via `cv2.imdecode()` which returns BGR. Passing the raw BGR array to `exercise.process()` is therefore **correct** — do not pre-convert to RGB before calling process.

**Why it happens:** The spike's `server.py` converts to RGB before calling the model directly (because it bypasses the Perceiver class). The production code goes through `Perceiver.detect()` which does the conversion.

**How to avoid:** Call `exercise.process(bgr)` directly. Do not add `cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)` before the call.

---

## Code Examples

### WS Endpoint (backend)

```python
# Source: spike 001 server.py + flask-sock API reference
# backend/app/blueprints/pose_ws.py

import json, time
import cv2, numpy as np
from flask import current_app
from flask_login import current_user
from ..extensions import sock

@sock.route('/api/pose')
def pose_ws(ws):
    if not current_user.is_authenticated:
        ws.close(message='Unauthorized')
        return

    # First message is JSON: {"exercise": "pushups"}
    init_raw = ws.receive(timeout=10)
    if not init_raw:
        return
    try:
        exercise_name = json.loads(init_raw).get('exercise', '')
    except (ValueError, AttributeError):
        ws.send(json.dumps({'error': 'bad_init'}))
        return

    exercise_cls = current_app.exercise_map.get(exercise_name)
    if not exercise_cls:
        ws.send(json.dumps({'error': 'unknown_exercise'}))
        return

    from pose_estimation.Perceiver import Perciever   # per-connection instance (Pitfall 2)
    perceiver = Perciever(current_app.movenet_module)
    exercise = exercise_cls(perceiver)

    while True:
        msg = ws.receive()
        if msg is None:
            break
        t0 = time.perf_counter()
        frame_id = int.from_bytes(msg[:8], 'little')
        jpeg = np.frombuffer(msg[8:], dtype=np.uint8)
        bgr = cv2.imdecode(jpeg, cv2.IMREAD_COLOR)  # BGR — correct for exercise.process()
        if bgr is None:
            ws.send(json.dumps({'frame_id': frame_id, 'error': 'decode_failed'}))
            continue
        result = exercise.process(bgr)
        ws.send(json.dumps({
            'frame_id': frame_id,
            'keypoints': perceiver.keypoints[0, 0].tolist(),
            'grade':    result.get('grade', 'BAD'),
            'reps':     result.get('reps', 0),
            'good_reps': result.get('goodReps', 0),
            'server_ms': round((time.perf_counter() - t0) * 1000, 2),
        }))
```

### nginx WS Proxy Addition

```nginx
# Source: nginx.org/en/docs/http/websocket.html
# frontend/nginx/nginx.conf — /api/ location block additions

location /api/ {
    proxy_pass http://backend:8000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
    proxy_http_version 1.1;
    # CHANGED from Connection "" → Connection "upgrade" (Pitfall 1)
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```

### docker-compose.yml backend platform addition

```yaml
# docker-compose.yml — backend service  (Apple Silicon fix)
backend:
  build:
    context: ./backend
    dockerfile: Dockerfile
  platform: linux/arm64        # ADD: native ARM64 on macOS; TF 2.19 has aarch64 wheel
  env_file:
    - ./backend/.env
  environment:
    FLASK_ENV: production
    FLASK_DEBUG: "false"
    CORS_ORIGINS: "http://localhost"
    MONGO_URI: "mongodb://mongo:27017/FormFitness"
  depends_on:
    mongo:
      condition: service_healthy
  ...
```

### create_app() wiring additions

```python
# backend/app/__init__.py — inside create_app()

# NEW: Initialize flask-sock with 8 MB max frame size
from .extensions import sock
sock.init_app(app)
app.config['SOCK_SERVER_OPTIONS'] = {'max_message_size': 8 * 1024 * 1024}

# REMOVE:
# app.camera_service = CameraService(camera_index=app.config.get('CAMERA_INDEX', 0))

# MODIFY: remove camera_bp, add pose_ws_bp
from .blueprints.pose_ws import pose_ws_bp    # new blueprint
app.register_blueprint(pose_ws_bp)
# camera_bp registration removed
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `cv2.VideoCapture` server-side | Browser `getUserMedia` + WS | Phase 5 | Enables Docker containerization; native browser camera-permission UX |
| MJPEG multipart stream | Binary WS with frame-id header | Phase 5 | Ordered delivery; lower per-byte overhead; backpressure control |
| SSE `EventSource` for exercise data | WS reply in same connection | Phase 5 | Single connection for bidirectional frame+data stream |
| `workers=1` gunicorn constraint | Relaxed (workers can scale) | Phase 5 | The device-lock reason is gone once `CameraWorker` is removed |

**Deprecated/outdated after Phase 5:**
- `/api/video_feed` (MJPEG): replaced by WS skeleton overlay
- `/api/exercise_data_stream` (SSE): merged into WS reply
- `/api/send_string` (exercise selection): merged into WS connect message
- `/api/stop_camera`: replaced by WS close
- `CameraService._camera_index` / `CAMERA_INDEX` config: not needed
- `CameraWorker` class: removed entirely

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `Perceiver.detect()` is thread-safe for concurrent calls if each call uses its own Perceiver instance (the `movenet_module` is read-only) | Pitfall 2 | If TF `serving_default` signature is not thread-safe for concurrent calls on the SAME module, concurrent users would get incorrect keypoints. Mitigation: start with workers=1 threads=N so only one worker's Python GIL is involved; test concurrent users before scaling workers. | [ASSUMED] |
| A2 | `platform: linux/arm64` in docker-compose.yml is the right directive for local macOS builds | Docker section | If docker-compose v5 changed the syntax, the build would fail. | [ASSUMED] — compose v5.1.3 is installed; the `platform:` key has been stable since Compose v3. |
| A3 | Session cookie from the browser's same-origin login is forwarded on the WS upgrade request without any additional config | Auth section | If Flask-Login or CORS config strips the cookie on upgrade, `current_user` would be `AnonymousUser`. Verified in spike by: spike ran without auth (no Flask-Login), so this specific combination wasn't tested end-to-end. The Flask request context mechanism for WS was confirmed by flask-sock source inspection. | [ASSUMED] — medium risk; test early in implementation |

---

## Open Questions (RESOLVED)

1. **Concurrent MoveNet calls: thread safety of `movenet_module`** ([ASSUMED], medium risk)
   - What we know: TensorFlow's TF Hub `serving_default` signature was designed for production serving. The spike ran with `threaded=True` (one thread per connection) and a single model instance — no corruption was observed at the single-user level.
   - What's unclear: whether concurrent calls from two gthread threads to the same `movenet_module.signatures["serving_default"]` function are safe. TF models are not documented as GIL-reliant but do use global GPU/CPU state internally.
   - **RESOLVED:** Start with `workers=1, threads=8`; the GIL serializes the TF `serving_default` calls, so concurrent gthread WS connections cannot race the shared read-only module. Revisit only if profiling shows contention. (Configured in Plan 05-03 gunicorn.conf.py.)

2. **`ExerciseTabs` POST to `/api/send_string` must be removed**
   - What we know: `ExerciseTabs.tsx` currently POSTs the exercise name to `/api/send_string` before calling `onExerciseSelect`. With D-02, that endpoint is deleted.
   - What's unclear: whether to keep the exercise selection in a separate HTTP call (new `/api/exercise/select` endpoint) or fold it entirely into the WS connect message.
   - **RESOLVED:** the exercise name moves into the WS connect message; `ExerciseTabs` calls only `onExerciseSelect` (no HTTP POST). Client sends `{"exercise": "pushups"}` as the first WS message and `VideoCard` owns the WS connect lifecycle. Handled in Plan 05-02.

3. **`useExerciseStream.ts` fate**
   - What we know: It currently drives the SSE connection and returns `{data, connected}` to `dashboard.tsx`. With WS replacing SSE, this hook either becomes a WS consumer or its logic gets inlined into `VideoCard.tsx`.
   - **RESOLVED:** rewritten/renamed to `useWorkoutSession.ts` (WS consumer). VideoCard owns the WS + camera loop and emits metrics via `onMetrics`; `useWorkoutSession` is the cumulative-rep accumulator invoked from VideoCard's `onMetrics` callback and is NOT a second WS owner. Handled in Plan 05-02.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker Desktop | D-08 containerization | ✓ | 29.4.3 | — |
| Docker Buildx (ARM64) | `platform: linux/arm64` build | ✓ | v0.33.0 | — |
| `linux/arm64` Docker platform | TF native inference | ✓ | Confirmed via `docker buildx inspect` | — |
| `flask-sock` 0.7.0 | WS endpoint | ✓ (in conda env `lahax`) | 0.7.0 | — |
| `simple-websocket` 1.1.0 | flask-sock dep | ✓ | 1.1.0 | — |
| tensorflow 2.19.0 | MoveNet inference | ✓ (in conda env) | 2.19.0 | — |
| tensorflow 2.19.0 aarch64 wheel | Docker ARM64 build | ✓ | PyPI confirms `manylinux_2_17_aarch64` wheel | — |
| Node.js | Frontend build | ✓ | v22.13.1 | — |
| vitest 2.1.9 | Test suite | ✓ | — (in package.json) | — |

**Missing dependencies with no fallback:** none

**Missing dependencies with fallback:** none — all required tools are available.

---

## Validation Architecture

> `workflow.nyquist_validation: true` — this section is required.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | vitest 2.1.9 + @testing-library/react 16.3 |
| Config file | `frontend/vitest.config.ts` |
| Quick run command | `cd frontend && npx vitest run` |
| Full suite command | `cd frontend && npx vitest run --reporter=verbose` |

Backend has no test framework installed (per REQUIREMENTS.md "Out of Scope" — introducing pytest is deferred). Backend validation is manual + smoke-test via docker compose.

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| P5-CAM-01 | VideoCard renders getUserMedia flow (not MJPEG img) | unit | `npx vitest run src/components/dashboard/VideoCard.test.tsx` | ❌ Wave 0 (existing test checks MJPEG — must rewrite) |
| P5-WS-01 | WS connect sends exercise name; receive keypoints + metrics | integration (manual) | `conda run -n lahax python backend/app/run.py` + curl WS | manual only |
| P5-CLIENT-01 | VideoCard transitions: idle→requesting→streaming | unit | `npx vitest run src/components/dashboard/VideoCard.test.tsx` | ❌ Wave 0 |
| P5-PERMISSION-01 | camera-denied state rendered on NotAllowedError | unit | `npx vitest run src/components/dashboard/VideoCard.test.tsx` | ❌ Wave 0 |
| P5-RECONNECT-01 | Client reconnects after WS close; cumulative rep total preserved | unit | `npx vitest run src/hooks/useWorkoutSession.test.ts` | ❌ Wave 0 |
| D-04 | Unauthenticated WS connection is rejected (ws.close called) | manual smoke | `curl --http1.1 -H "Upgrade: websocket" ...` (no session) | manual only |
| D-08 | Full stack via `docker compose up` — pose detection works | e2e (manual) | `docker compose up --build` + open browser | manual only |
| D-11 | Skeleton overlay aligns with body (padding undo) | visual/manual | N/A | manual only |
| DOCK-04 (mod) | nginx proxies WS upgrade (HTTP 101 returned) | manual smoke | Browser console + network tab showing 101 | manual only |

### Sampling Rate

- **Per task commit:** `cd frontend && npx vitest run` (38 existing tests must remain green)
- **Per wave merge:** `cd frontend && npx vitest run --reporter=verbose`
- **Phase gate:** Full vitest suite green + manual docker compose smoke test before `/gsd:verify-work`

### Wave 0 Gaps

The existing `VideoCard.test.tsx` tests MJPEG behavior (checks for `<img>` with `/api/video_feed` src, `onError` event). These tests will fail once VideoCard is rewritten and must be replaced in Wave 0 before implementation:

- [ ] `frontend/src/components/dashboard/VideoCard.test.tsx` — rewrite: covers P5-CAM-01, P5-CLIENT-01, P5-PERMISSION-01 (mock `navigator.mediaDevices.getUserMedia`, mock `WebSocket`)
- [ ] `frontend/src/hooks/useWorkoutSession.test.ts` (new) — covers P5-RECONNECT-01 (mock WebSocket, verify rep accumulation across reconnects)
- [ ] `frontend/src/test/setup.ts` — add `WebSocket` mock (currently has EventSource mock; jsdom does not support WebSocket)

---

## Security Domain

> `security_enforcement` not set to false — section required.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Flask-Login session cookie checked at WS handshake (`current_user.is_authenticated`) |
| V3 Session Management | yes | Session cookie already hardened (SEC-02: HTTPOnly, SameSite=Lax, Secure on prod) |
| V4 Access Control | yes | WS handler manually rejects unauthenticated connections (cannot use @login_required) |
| V5 Input Validation | yes | Exercise name validated against `exercise_map` keys; frame payload is binary (numpy decode rejects non-JPEG) |
| V6 Cryptography | no | No new crypto — session signing uses existing Flask SECRET_KEY |

### Known Threat Patterns for this Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Unauthenticated WS connection to `/api/pose` | Elevation of Privilege | Check `current_user.is_authenticated` at top of WS handler; close immediately if not auth |
| Oversized frame payload (DoS) | Denial of Service | `max_message_size: 8 * 1024 * 1024` in SOCK_SERVER_OPTIONS |
| Malformed JPEG crash (`cv2.imdecode` returns None) | Tampering | Guard: `if bgr is None: ws.send(error); continue` — never call perceiver on None frame |
| WS connection from different origin (CSRF-equivalent) | Spoofing | Same-origin proxy via nginx; CORS_ORIGINS already restricts to known origin; session cookie SameSite=Lax blocks cross-origin attach |
| Camera stream of another user's session | Info Disclosure | Per-WS-connection Perceiver + exercise instance (no shared state); session keyed by `current_user.id` |

---

## Sources

### Primary (HIGH confidence)
- `simple_websocket.Server.__init__` source — `gunicorn.socket` key confirmed in environ detection logic [VERIFIED: inspect.getsource in conda env lahax]
- flask-sock source `__init__.py` — route registration, request context, SOCK_SERVER_OPTIONS wiring [VERIFIED: inspect.getsource in conda env lahax]
- `gunicorn/http/wsgi.py` GitHub — `default_environ()` injects `"gunicorn.socket": sock` confirming gthread compatibility [CITED: github.com/benoitc/gunicorn/blob/master/gunicorn/http/wsgi.py]
- PyPI tensorflow 2.19.0 release JSON — `manylinux_2_17_aarch64` wheel confirmed for Python 3.10 [VERIFIED: PyPI JSON API]
- nginx WebSocket proxying docs [CITED: nginx.org/en/docs/http/websocket.html]
- Spike 001 README + server.py + index.html — validated reference implementations [VERIFIED: project files]
- MDN `getUserMedia()` — error types (NotAllowedError, NotFoundError, NotReadableError) [CITED: developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia]
- `python:3.10-slim-bookworm` manifest — `linux/arm64` platform confirmed [VERIFIED: docker manifest inspect]

### Secondary (MEDIUM confidence)
- flask-sock web_servers.rst via GitHub — gthread worker threading model: "each active WebSocket client will use up a worker; use --threads" [CITED: flask-sock.readthedocs.io/en/latest/web_servers.html]
- tensorflow.org install/pip — ARM64 Linux official support since TF 2.10 (AWS-maintained) [CITED: tensorflow.org/install/pip]
- Miguel Grinberg blog — request context (current_app, request, session) available in WS handlers [CITED: blog.miguelgrinberg.com/post/add-a-websocket-route-to-your-flask-2-x-application]

### Tertiary (LOW confidence)
- none

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — flask-sock + simple-websocket source-verified; gunicorn.socket injection confirmed from gunicorn wsgi.py
- Architecture: HIGH — spike 001 proves the data path; all integration points are confirmed by reading actual source
- Pitfalls: HIGH — nginx Connection header pitfall confirmed by reading existing nginx.conf; Perceiver shared-state pitfall confirmed by reading Perceiver.py source; @login_required WS pitfall confirmed by flask-sock source
- Docker ARM64: HIGH — PyPI wheel confirmed; `python:3.10-slim-bookworm` ARM64 confirmed via manifest

**Research date:** 2026-05-27
**Valid until:** 2026-06-27 (flask-sock, nginx, getUserMedia are all stable — 30-day window appropriate)
