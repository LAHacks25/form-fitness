# Phase 5: Browser-based Camera Capture — Pattern Map

**Mapped:** 2026-05-27
**Files analyzed:** 10 new/modified files
**Analogs found:** 10 / 10

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `backend/app/blueprints/pose_ws.py` (new) | blueprint/handler | event-driven (WS) | `.planning/spikes/001-ws-roundtrip-latency/server.py` | exact (data path) + `backend/app/blueprints/camera.py` (auth pattern) |
| `backend/app/services/camera_service.py` | service | registry/stateless | `backend/app/services/camera_service.py` (self — rewrite) | self-rewrite: remove CameraWorker, keep registry skeleton |
| `backend/app/__init__.py` | config/wiring | — | `backend/app/__init__.py` (self — modify) | self-modify: add sock init, remove camera_service wiring |
| `backend/app/extensions.py` | config | — | `backend/app/extensions.py` (self — add one line) | self-modify: add `Sock` singleton |
| `backend/config.py` | config | — | `backend/config.py` (self — modify) | self-modify: remove CAMERA_INDEX |
| `backend/gunicorn.conf.py` | config | — | `backend/gunicorn.conf.py` (self — modify) | self-modify: relax workers comment |
| `frontend/src/components/dashboard/VideoCard.tsx` | component | event-driven (WS + getUserMedia) | `.planning/spikes/001-ws-roundtrip-latency/index.html` (exact data path) + `frontend/src/components/dashboard/VideoCard.tsx` (self — state machine shell, CSS classes) | exact (spike) + self-extend |
| `frontend/src/hooks/useWorkoutSession.ts` (rename/rewrite of `useExerciseStream.ts`) | hook | event-driven (WS) | `frontend/src/hooks/useExerciseStream.ts` (self — SSE → WS conversion) | role-match (same shape, different transport) |
| `frontend/nginx/nginx.conf` | config/infra | — | `frontend/nginx/nginx.conf` (self — modify `/api/` block) | self-modify: two header lines |
| `docker-compose.yml` | config/infra | — | `docker-compose.yml` (self — modify backend service) | self-modify: add `platform:` line |

**Test files also classified:**

| New/Modified Test File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `frontend/src/components/dashboard/VideoCard.test.tsx` (rewrite) | test | — | `frontend/src/components/dashboard/VideoCard.test.tsx` (self — rewrite) | self-rewrite: same test structure, all assertions change |
| `frontend/src/hooks/useWorkoutSession.test.ts` (new) | test | — | (no existing hook test) — follow `VideoCard.test.tsx` structure | role-match |
| `frontend/src/test/setup.ts` (modify) | test config | — | `frontend/src/test/setup.ts` (self — add WebSocket mock) | self-modify |

---

## Pattern Assignments

---

### `backend/app/blueprints/pose_ws.py` (blueprint, event-driven WS)

**Primary analog:** `.planning/spikes/001-ws-roundtrip-latency/server.py`
**Auth analog:** `backend/app/blueprints/camera.py` (lines 1-18) + `backend/app/blueprints/auth.py` (lines 67-70 — `current_user.is_authenticated` check pattern)

#### Imports pattern
Source: spike `server.py` lines 1-22 + `camera.py` lines 1-16 combined:
```python
import json
import time

import cv2
import numpy as np
from flask import Blueprint, current_app
from flask_login import current_user

from ..extensions import sock
```

#### Auth pattern (CRITICAL — do NOT use `@login_required`)
Source: `camera.py` uses `@login_required` — this is the **anti-pattern** to avoid on WS routes.
The correct pattern, per RESEARCH.md Pitfall 5:
```python
@sock.route('/api/pose')
def pose_ws(ws):
    # Check auth manually — @login_required would 302-redirect, breaking WS upgrade
    if not current_user.is_authenticated:
        ws.close(message='Unauthorized')
        return
```
Reference: `auth.py` lines 67-70 uses `current_user.is_authenticated` for the same manual check pattern in `check_auth()`.

#### WS connect-init pattern (first message is JSON config)
Source: RESEARCH.md Pattern 1 + spike `server.py` lines 58-89:
```python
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
```

#### Per-connection Perceiver instantiation (CRITICAL — avoid shared state, Pitfall 2)
Source: RESEARCH.md Pitfall 2 + `__init__.py` lines 42-47 (existing `app.perceiver` is the shared instance to NOT use):
```python
    # Per-connection instance — do NOT use current_app.perceiver (Pitfall 2)
    from pose_estimation.Perceiver import Perciever
    perceiver = Perciever(current_app.movenet_module)
    exercise = exercise_cls(perceiver)
```

#### Core receive loop (binary frame-id + JPEG decode + exercise.process)
Source: spike `server.py` lines 62-89 — note the BGR passthrough (Pitfall 6: do not pre-convert):
```python
    while True:
        msg = ws.receive()
        if msg is None:
            break
        t0 = time.perf_counter()
        # 8-byte little-endian frame_id header (D-09)
        frame_id = int.from_bytes(msg[:8], 'little')
        jpeg = np.frombuffer(msg[8:], dtype=np.uint8)
        bgr = cv2.imdecode(jpeg, cv2.IMREAD_COLOR)  # BGR — correct for exercise.process()
        if bgr is None:
            ws.send(json.dumps({'frame_id': frame_id, 'error': 'decode_failed'}))
            continue
        result = exercise.process(bgr)  # Pitfall 6: pass BGR directly, Perceiver converts internally
        ws.send(json.dumps({
            'frame_id': frame_id,
            'keypoints': perceiver.keypoints[0, 0].tolist(),
            'grade':     result.get('grade', 'BAD'),
            'reps':      result.get('reps', 0),
            'good_reps': result.get('goodReps', 0),
            'server_ms': round((time.perf_counter() - t0) * 1000, 2),
        }))
```

#### Blueprint vs sock.route note
The `@sock.route` decorator attaches directly to the `Sock` singleton — it does NOT use Flask `Blueprint`. To keep the file self-contained while still registering with the app factory, import `sock` from `extensions` and use it directly. The function is referenced via `pose_ws_bp` if a separate Blueprint is also used for HTTP routes in the same file, or just registered via sock. The `create_app()` import of the module is sufficient to register the WS route.

---

### `backend/app/services/camera_service.py` (service, registry — rewrite)

**Self-rewrite.** Remove `CameraWorker` entirely and reduce `CameraService` to a per-connection exercise-state registry.

#### Current structure to delete
Source: `camera_service.py` lines 1-179:
- Delete: `CameraWorker` class (lines 21-113) — entire device-polling loop
- Delete: `CameraService.__init__` `camera_index` param and `_camera_index` field (lines 118-121)
- Delete: `CameraService.start_session` (lines 123-143) — replaced by per-WS instantiation in `pose_ws.py`
- Delete: `CameraService.get_frame`, `get_latest_data` (lines 159-179)
- Keep structural pattern: `threading.Lock()` registry pattern (lines 128-135) as the registry lock idiom if per-connection cleanup is needed

#### New minimal shape
The new `CameraService` is a thin registry keying per-`current_user.id` exercise instances (if session resumption is ever needed), or simply removed entirely since the WS handler is self-contained:
```python
"""
CameraService — per-WebSocket-connection exercise state registry.

Phase 5: CameraWorker and cv2.VideoCapture removed entirely.
Exercise instances now live for the duration of a single WS connection,
instantiated directly in the pose_ws handler. This class is retained as
a namespace stub in case per-user session metadata is needed later.

No Flask imports allowed in this module (REF-04 service-layer constraint).
"""
import threading


class CameraService:
    """Stub registry — Phase 5: no device state; per-connection exercise
    instances live in pose_ws.py handler scope, not here."""

    def __init__(self):
        self._lock = threading.Lock()
        # Reserved for future per-user session metadata (e.g., rep totals, history)
```

---

### `backend/app/__init__.py` (modify — 5 targeted changes)

**Self-modify.** The create_app() wiring changes. The existing structure is the pattern to preserve.

#### Current imports to remove
Source: `__init__.py` lines 12-22:
```python
# REMOVE these lines:
from .blueprints.camera import camera_bp        # line 13
from .services.camera_service import CameraService  # line 20
```

#### Extension init block to add (after `bcrypt`/`login_manager`)
Source: `extensions.py` lines 1-7 (existing pattern) — add Sock alongside:
```python
# ADD to extensions.py:
from flask_sock import Sock
sock = Sock()
```
Then in `create_app()`:
```python
# ADD after bcrypt.init_app(app):
from .extensions import sock
sock.init_app(app)
app.config['SOCK_SERVER_OPTIONS'] = {'max_message_size': 8 * 1024 * 1024}
```

#### MoveNet block to modify
Source: `__init__.py` lines 31-48 — keep `movenet_module` load, keep `exercise_map`, remove `app.perceiver` and `app.camera_service`:
```python
# KEEP:
app.movenet_module = movenet_module   # ADD this line — expose module for per-conn Perceiver
app.exercise_map = { ... }

# REMOVE:
app.perceiver = Perciever(movenet_module)         # shared Perceiver is Pitfall 2
app.camera_service = CameraService(camera_index=app.config.get('CAMERA_INDEX', 0))
```
Note: `movenet_module` must be stored on `app` (as `app.movenet_module`) so `pose_ws.py` can access it via `current_app.movenet_module`.

#### Blueprint registration to modify
Source: `__init__.py` lines 109-113:
```python
# REMOVE:
app.register_blueprint(camera_bp)

# ADD (importing the module registers the @sock.route):
from .blueprints import pose_ws  # noqa: F401 — import triggers @sock.route registration
```

---

### `backend/app/extensions.py` (modify — add Sock singleton)

**Self-modify.** Add one import and one singleton alongside existing `bcrypt`/`login_manager`.

#### Current file (lines 1-7) — pattern to follow:
```python
"""Flask extension singletons — instantiated unbound, init_app() called by create_app."""
from flask_bcrypt import Bcrypt
from flask_login import LoginManager

bcrypt = Bcrypt()
login_manager = LoginManager()
```

#### Add after existing lines:
```python
from flask_sock import Sock

sock = Sock()
```

---

### `backend/config.py` (modify — remove CAMERA_INDEX)

**Self-modify.** Source: `config.py` lines 29-30.

#### Lines to delete:
```python
# DELETE these 4 lines:
    # OpenCV VideoCapture device index. Default 0 = first device. On macOS with
    # Continuity Camera enabled, index 0 is the iPhone; the built-in webcam is
    # usually 1. Set CAMERA_INDEX=1 to pin the built-in cam.
    CAMERA_INDEX = int(os.getenv('CAMERA_INDEX', '0'))
```

The `MOVENET_MODEL_PATH` config key stays unchanged (lines 25-26). All other `Config` fields stay unchanged.

---

### `backend/gunicorn.conf.py` (modify — relax workers comment, increase threads)

**Self-modify.** Source: `gunicorn.conf.py` lines 1-24 — the values are mostly correct; only the rationale comment and `threads` value change.

#### Current block (lines 1-10 — comment block to rewrite):
```python
# backend/gunicorn.conf.py
# gthread is the ONLY correct worker class for this app.
# Rationale:
#   - cv2.VideoCapture.read() is a blocking C extension: gevent/eventlet stall
#   - workers=1: one webcam device, one in-memory CameraService registry
#   - threads=4: MJPEG thread + SSE thread + 2 API threads, all in one process
#   - timeout=0: MJPEG/SSE streams never "complete" — watchdog must be disabled
#   - preload_app=True: TF model loaded once in master, shared via CoW fork
#   - worker_tmp_dir=/dev/shm: heartbeat files use shared memory (faster in Docker)
```

#### Replacement rationale and updated values:
```python
# backend/gunicorn.conf.py
# gthread is the correct worker class for flask-sock.
# simple-websocket detects 'gunicorn.socket' in WSGI environ (all worker classes
# including gthread inject it). Each active WS client holds one thread for the
# duration of the connection.
# workers=1: single user local dev; increase to 2+ for production multi-user.
#   (workers=1 constraint previously existed for cv2.VideoCapture device-lock —
#    that constraint is REMOVED in Phase 5.)
# threads=8: 1 WS per concurrent user + HTTP threads; 8 is sufficient for local dev.
# timeout=0: WS connections are long-lived — watchdog must be disabled.
# preload_app=True: TF model loaded once in master; CoW fork into workers.
# max_requests=0: NEVER recycle — recycling kills in-flight WS connections.

bind = "0.0.0.0:8000"
worker_class = "gthread"
workers = 1
threads = 8          # was 4; each active WS client uses one thread
timeout = 0
keepalive = 5
preload_app = True
worker_tmp_dir = "/dev/shm"
max_requests = 0
accesslog = "-"
errorlog = "-"
loglevel = "info"
```

---

### `frontend/src/components/dashboard/VideoCard.tsx` (rewrite — component, event-driven)

**Primary analog:** `.planning/spikes/001-ws-roundtrip-latency/index.html` (JavaScript sections)
**Structure analog:** `frontend/src/components/dashboard/VideoCard.tsx` (existing — preserve CSS class conventions and component import patterns)

#### Imports pattern
Source: current `VideoCard.tsx` lines 1-6 — keep all, add `useRef`/`useEffect`, add lucide icons, remove `toast`:
```typescript
import { useState, useCallback, useRef, useEffect } from "react";
import { VideoOff, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
```

#### State machine type (6 states — expanded from 4)
Source: `UI-SPEC.md` lines 139-148 + current `VideoCard.tsx` line 7:
```typescript
type VideoState =
  | "idle"
  | "requesting"      // NEW: getUserMedia prompt is showing
  | "streaming"       // CHANGED: <video>+<canvas>, not <img>
  | "reconnecting"    // NEW: mid-workout WS drop, backoff in progress
  | "camera-denied"   // NEW: NotAllowedError / PermissionDeniedError (D-07)
  | "error";          // KEPT: device error or backoff exhausted
```

#### Props interface (extended)
Source: current `VideoCard.tsx` lines 9-14 — add `onMetrics` callback:
```typescript
interface VideoCardProps {
  active: boolean;
  /** Called each time the server returns a metrics frame during streaming. */
  onMetrics?: (metrics: { grade: string; reps: number; goodReps: number; keypoints: number[][] }) => void;
}
```

#### Camera permission error detection
Source: spike `index.html` line 139 + RESEARCH.md Pattern 4:
```typescript
const PERMISSION_ERRORS = new Set(['NotAllowedError', 'PermissionDeniedError']);
const DEVICE_ERRORS = new Set(['NotFoundError', 'NotReadableError', 'DevicesNotFoundError']);
```

#### getUserMedia call
Source: RESEARCH.md Pattern 4 + D-10 (384px ideal width):
```typescript
async function requestCamera(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 384 } },
    audio: false,
  });
}
```

#### Ref pattern for imperative DOM/WS access
Source: React convention; spike uses plain JS variables — in React these become refs:
```typescript
const videoRef = useRef<HTMLVideoElement>(null);
const capCanvasRef = useRef<HTMLCanvasElement>(null);   // off-screen capture canvas
const overlayRef = useRef<HTMLCanvasElement>(null);     // visible skeleton canvas
const wsRef = useRef<WebSocket | null>(null);
const streamRef = useRef<MediaStream | null>(null);
const inFlightRef = useRef(0);
const nextFrameIdRef = useRef(1);
const reconnectAttemptRef = useRef(0);
const cumulativeRepsRef = useRef(0);   // D-06: client owns cumulative total
```

#### captureAndSend function
Source: spike `index.html` lines 178-195:
```typescript
function captureAndSend(ws: WebSocket, video: HTMLVideoElement, cap: HTMLCanvasElement) {
  if (ws.readyState !== WebSocket.OPEN || inFlightRef.current >= MAX_IN_FLIGHT) return;
  const ctx = cap.getContext('2d')!;
  ctx.drawImage(video, 0, 0, cap.width, cap.height);
  cap.toBlob((blob) => {
    if (!blob || ws.readyState !== WebSocket.OPEN) return;
    blob.arrayBuffer().then((buf) => {
      const out = new Uint8Array(8 + buf.byteLength);
      new DataView(out.buffer).setBigUint64(0, BigInt(nextFrameIdRef.current++), true);
      out.set(new Uint8Array(buf), 8);
      inFlightRef.current++;
      ws.send(out);
    });
  }, 'image/jpeg', 0.6);  // quality 0.6 (D-10)
}
const MAX_IN_FLIGHT = 2;  // D-10
```

#### Reconnect backoff
Source: RESEARCH.md Pattern 4 + D-06:
```typescript
const BACKOFF_MS = [500, 1000, 2000, 4000, 8000];  // 5 attempts

function connectWS(exerciseName: string) {
  const attempt = reconnectAttemptRef.current;
  if (attempt >= BACKOFF_MS.length) {
    setVideoState('error');
    return;
  }
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/pose`);
  ws.binaryType = 'arraybuffer';
  wsRef.current = ws;

  ws.onopen = () => {
    ws.send(JSON.stringify({ exercise: exerciseName }));
    reconnectAttemptRef.current = 0;
    setVideoState('streaming');
  };
  ws.onclose = () => {
    reconnectAttemptRef.current++;
    setVideoState('reconnecting');
    setTimeout(() => connectWS(exerciseName), BACKOFF_MS[attempt] ?? 8000);
  };
  ws.onmessage = (ev) => {
    const d = JSON.parse(ev.data as string);
    inFlightRef.current = Math.max(0, inFlightRef.current - 1);
    if (d.error) return;
    // D-06: client accumulates server deltas into cumulative total
    cumulativeRepsRef.current = ...; // see useWorkoutSession pattern below
    drawSkeleton(d.keypoints, overlayRef.current!);
    onMetrics?.({ grade: d.grade, reps: d.reps, goodReps: d.good_reps, keypoints: d.keypoints });
  };
}
```

#### drawSkeleton function (padding-aware — D-11)
Source: spike `index.html` lines 250-268 — **this is the exact implementation to copy**:
```typescript
const EDGES = [[0,1],[0,2],[1,3],[2,4],[0,5],[0,6],[5,7],[7,9],[6,8],[8,10],
               [5,6],[5,11],[6,12],[11,12],[11,13],[13,15],[12,14],[14,16]];

function drawSkeleton(kp: number[][], canvas: HTMLCanvasElement) {
  const W = canvas.width, H = canvas.height;
  const side = Math.max(W, H);
  const padX = (side - W) / 2, padY = (side - H) / 2;
  const px = (i: number) => kp[i][1] * side - padX;
  const py = (i: number) => kp[i][0] * side - padY;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);
  ctx.lineWidth = 3; ctx.strokeStyle = '#22c55e'; ctx.fillStyle = '#f59e0b';
  for (const [a, b] of EDGES) {
    if (kp[a][2] < 0.3 || kp[b][2] < 0.3) continue;
    ctx.beginPath(); ctx.moveTo(px(a), py(a)); ctx.lineTo(px(b), py(b)); ctx.stroke();
  }
  for (let i = 0; i < 17; i++) {
    if (kp[i][2] < 0.3) continue;
    ctx.beginPath(); ctx.arc(px(i), py(i), 4, 0, Math.PI * 2); ctx.fill();
  }
}
```

#### Streaming JSX layer structure
Source: current `VideoCard.tsx` lines 82-129 (container/overlay pattern) + `UI-SPEC.md` lines 174-183:
```tsx
{videoState === 'streaming' || videoState === 'reconnecting' ? (
  <>
    <video
      ref={videoRef}
      autoPlay playsInline muted
      className="absolute inset-0 w-full h-full object-cover"
      style={{ transform: 'scaleX(-1)' }}
    />
    <canvas
      ref={overlayRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
      style={{ transform: 'scaleX(-1)' }}
    />
    {/* Grade overlay badge — ONLY glassmorphic element (UI-16) */}
    <div className="absolute top-3 left-3">
      <span className={cn(
        "inline-flex items-center rounded-lg px-3 py-1 text-sm font-semibold",
        "backdrop-blur-md bg-black/40 border border-white/20 text-white"
      )}>{grade}</span>
    </div>
    {/* Stop button */}
    <div className="absolute bottom-3 right-3">
      <Button variant="outline" size="sm" onClick={handleStop}
        className="bg-black/50 border-white/20 text-white hover:bg-black/70">
        Stop
      </Button>
    </div>
    {/* Reconnecting scrim */}
    {videoState === 'reconnecting' && (
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 gap-3">
        <span className="animate-pulse inline-block h-3 w-3 rounded-full bg-amber-500" />
        <p className="text-sm font-normal text-white">Connection lost</p>
        <p className="text-xs text-zinc-300">
          Attempt {reconnectAttemptRef.current} of {BACKOFF_MS.length} — reconnecting…
        </p>
      </div>
    )}
  </>
) : null}
```

#### camera-denied state JSX
Source: `UI-SPEC.md` lines 199-209 + current `VideoCard.tsx` lines 133-141 (error state shape):
```tsx
{videoState === 'camera-denied' && (
  <div className="flex flex-col items-center gap-4 p-6 text-center">
    <VideoOff className="h-8 w-8 text-muted-foreground mb-1" />
    <p className="text-sm font-normal text-foreground">Camera access needed</p>
    <p className="text-sm text-muted-foreground max-w-xs">
      Allow camera access in your browser to start a workout. Click Retry after granting permission.
    </p>
    <Button variant="default" onClick={handleRetry}>Retry</Button>
  </div>
)}
```

#### Card container (unchanged from Phase 4)
Source: current `VideoCard.tsx` lines 62-64 — these classes are locked and must not change:
```tsx
<div className="relative flex flex-col bg-zinc-800 rounded-2xl shadow-lg overflow-hidden">
  <div className="relative aspect-video w-full bg-zinc-900 flex items-center justify-center">
```

---

### `frontend/src/hooks/useWorkoutSession.ts` (rewrite of `useExerciseStream.ts`, hook, event-driven)

**Analog:** `frontend/src/hooks/useExerciseStream.ts` — same hook shape (`active` param, returns `{data, connected}`), transport changes from `EventSource` to `WebSocket`.

#### Current structure to preserve
Source: `useExerciseStream.ts` lines 1-59 — keep the same return shape and `active` guard pattern:
```typescript
export interface WorkoutSession {
  grade: string;
  reps: number;
  goodReps: number;
  keypoints: number[][];
  connected: boolean;
  cumulativeReps: number;  // D-06: client-owned total across reconnects
}

const DEFAULT_SESSION: WorkoutSession = {
  grade: '', reps: 0, goodReps: 0, keypoints: [], connected: false, cumulativeReps: 0,
};
```

#### Hook signature (matches existing useExerciseStream pattern)
Source: `useExerciseStream.ts` lines 19-25:
```typescript
export function useWorkoutSession(active: boolean, exerciseName: string) {
  const [session, setSession] = useState<WorkoutSession>(DEFAULT_SESSION);
  // wsRef pattern mirrors the VideoCard captureLoop pattern
  const wsRef = useRef<WebSocket | null>(null);
  const cumulativeRepsRef = useRef(0);  // D-06: persists across reconnects
```

#### useEffect cleanup pattern
Source: `useExerciseStream.ts` lines 23-56 — the `if (!active) { cleanup; return; }` guard and `return () => { cleanup }` pattern:
```typescript
  useEffect(() => {
    if (!active || !exerciseName) {
      setSession(DEFAULT_SESSION);
      return;
    }
    // ... WS setup ...
    return () => {
      ws.close();
      setSession(prev => ({ ...prev, connected: false }));
    };
  }, [active, exerciseName]);
```

#### onmessage handler with cumulative rep tracking (D-06)
Source: D-06 decision + `useExerciseStream.ts` lines 33-38 (parse pattern):
```typescript
    ws.onmessage = (ev) => {
      const d = JSON.parse(ev.data as string);
      if (d.error) return;
      // D-06: server reps field is per-connection; client accumulates the delta
      // Simple approach: server reports current connection's rep count; on reconnect
      // the server resets to 0. The client stores the total before reconnect and adds.
      setSession(prev => ({
        ...prev,
        grade: d.grade,
        reps: d.reps,
        goodReps: d.good_reps,
        keypoints: d.keypoints,
        cumulativeReps: cumulativeRepsRef.current,
      }));
    };
```

---

### `frontend/nginx/nginx.conf` (modify — add WS Upgrade headers)

**Self-modify.** Source: `nginx.conf` lines 30-53 (the `/api/` block).

#### Current line to REPLACE (line 52 — the critical change, Pitfall 1)
```nginx
# REPLACE THIS LINE:
proxy_set_header Connection "";
```

#### Two lines to ADD (after existing proxy_http_version line)
Source: RESEARCH.md Pattern 3 + nginx.org WS proxying docs:
```nginx
# ADD THESE TWO LINES (replacing the Connection "" line):
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection "upgrade";
```

The complete updated `/api/` block after modification:
```nginx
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
    # CHANGED from Connection "" (SSE era) → WS upgrade (Phase 5)
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```

---

### `docker-compose.yml` (modify — add platform + enable backend)

**Self-modify.** Source: `docker-compose.yml` lines 33-60 (backend service).

#### Comment block to replace (lines 1-9)
Source: `docker-compose.yml` lines 1-9 — the macOS camera limitation comment is no longer accurate:
```yaml
# REMOVE the "IMPORTANT — macOS camera limitation" block (lines 5-9)
# REPLACE with:
# Phase 5: backend is now fully containerized (no /dev/video* device needed).
# The browser captures the webcam; backend never opens a camera device.
# Run the full stack: docker compose up --build
```

#### Platform directive to ADD to backend service (after `dockerfile:` line)
Source: RESEARCH.md docker-compose.yml pattern + D-08 + Pitfall 4:
```yaml
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    platform: linux/arm64        # ADD: native ARM64 on macOS; avoids AVX emulation (Pitfall 4)
```

#### Port for mongo to REMOVE (macOS host-run workaround no longer needed)
Source: `docker-compose.yml` lines 20-21 — the `ports: "127.0.0.1:27017:27017"` was for the host-run backend. With backend containerized, this is unnecessary (though harmless to keep for local debugging):
```yaml
# OPTIONAL REMOVE from mongo service:
    ports:
      - "127.0.0.1:27017:27017"
```

---

### Test files

#### `frontend/src/components/dashboard/VideoCard.test.tsx` (rewrite)

**Self-rewrite.** All existing test assertions check MJPEG `<img>` behavior (lines 32-106) and must be replaced.

#### Structure to preserve (lines 1-20)
Source: `VideoCard.test.tsx` lines 1-19:
```typescript
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { VideoCard } from "./VideoCard";

// Remove the sonner toast mock (toast.error is removed in Phase 5)
// Add navigator.mediaDevices and WebSocket mocks instead
```

#### Mock pattern (mirror EventSource mock in setup.ts)
Source: `frontend/src/test/setup.ts` lines 3-28 — the `MockEventSource` class is the structural template for the WS mock; same approach applied to `WebSocket`:
```typescript
// In test file or setup.ts:
const mockWs = {
  OPEN: 1, CLOSED: 3,
  readyState: 1,
  send: vi.fn(),
  close: vi.fn(),
  onopen: null as ((ev: Event) => void) | null,
  onclose: null as ((ev: CloseEvent) => void) | null,
  onerror: null as ((ev: Event) => void) | null,
  onmessage: null as ((ev: MessageEvent) => void) | null,
  binaryType: 'arraybuffer' as BinaryType,
};
vi.stubGlobal('WebSocket', vi.fn(() => mockWs));

// navigator.mediaDevices mock:
Object.defineProperty(navigator, 'mediaDevices', {
  value: {
    getUserMedia: vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: vi.fn() }],
    }),
  },
  writable: true,
});
```

#### Key test cases to write
Source: RESEARCH.md Validation Architecture table (lines 718-726):
- P5-CAM-01: `renders getUserMedia flow (not MJPEG img)` — assert no `<img>`, assert `getUserMedia` called on Start
- P5-CLIENT-01: `idle→requesting→streaming transitions` — mock ws.onopen callback
- P5-PERMISSION-01: `camera-denied state on NotAllowedError` — reject getUserMedia with `{ name: 'NotAllowedError' }`
- D-07: `camera-denied shows inline state (no toast)` — assert `VideoOff` icon visible, assert `toast.error` not called

#### `frontend/src/test/setup.ts` (modify — add WebSocket mock)

**Self-modify.** Source: `setup.ts` lines 27-28 — same pattern as EventSource polyfill:
```typescript
// ADD at end of setup.ts — mirrors the MockEventSource pattern (lines 3-28):
class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  readyState: number = MockWebSocket.CONNECTING;
  binaryType: BinaryType = 'blob';
  onopen: ((ev: Event) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  url: string;

  constructor(url: string, _protocols?: string | string[]) {
    this.url = url;
  }

  send(_data: string | ArrayBufferLike | Blob | ArrayBufferView): void {}
  close(_code?: number, _reason?: string): void {
    this.readyState = MockWebSocket.CLOSED;
  }
}

if (typeof globalThis.WebSocket === 'undefined') {
  (globalThis as unknown as Record<string, unknown>).WebSocket = MockWebSocket;
}
```

---

## Shared Patterns

### Auth check on WS routes (manual — NOT `@login_required`)
**Source:** `backend/app/blueprints/auth.py` lines 67-70 (`current_user.is_authenticated` guard) + RESEARCH.md Pitfall 5
**Apply to:** `backend/app/blueprints/pose_ws.py` (the only WS route)
```python
if not current_user.is_authenticated:
    ws.close(message='Unauthorized')
    return
```

### Extension singleton + `init_app()` wiring
**Source:** `backend/app/extensions.py` lines 1-7 + `backend/app/__init__.py` lines 15, 78-79
**Apply to:** Adding `Sock` to `extensions.py` and `sock.init_app(app)` in `create_app()`
```python
# extensions.py — add alongside existing:
sock = Sock()

# __init__.py create_app() — add alongside bcrypt.init_app / login_manager.init_app:
sock.init_app(app)
```

### Blueprint thin-handler pattern (≤15 lines, REF-04)
**Source:** `backend/app/blueprints/camera.py` docstring + `backend/app/blueprints/workout.py`
**Apply to:** `backend/app/blueprints/pose_ws.py` — the WS handler body is inherently longer than 15 lines due to the receive loop; the REF-04 budget applies to HTTP handlers. The WS handler is the exception (it owns the connection lifecycle).

### Pydantic validation + error handler
**Source:** `backend/app/__init__.py` lines 101-106 + `backend/app/blueprints/camera.py` line 62
**Apply to:** `pose_ws.py` — exercise name validation uses dict lookup (`exercise_map.get()`), not Pydantic, because the input arrives over WS binary frame (not HTTP JSON body). The existing `@app.errorhandler(ValidationError)` does NOT fire for WS handlers.

### CSS class lock (bg-zinc-800 card / bg-zinc-900 video area / glassmorphism on badge only)
**Source:** `frontend/src/components/dashboard/VideoCard.tsx` lines 62-64, 116-127 + `UI-SPEC.md` lines 83-108
**Apply to:** `VideoCard.tsx` rewrite — these classes are locked by UI-SPEC and must not change:
- Card: `bg-zinc-800 rounded-2xl shadow-lg overflow-hidden`
- Video area: `aspect-video w-full bg-zinc-900`
- Grade badge (only glassmorphic element): `backdrop-blur-md bg-black/40 border border-white/20 text-white`

### EventSource → WebSocket hook conversion pattern
**Source:** `frontend/src/hooks/useExerciseStream.ts` lines 19-58
**Apply to:** `frontend/src/hooks/useWorkoutSession.ts` — same `useEffect` + `active` guard + cleanup pattern; `EventSource` constructor replaced by `WebSocket` constructor; `es.onmessage` replaced by `ws.onmessage`.

---

## No Analog Found

All files have analogs. No files required external research-only patterns.

| File | Note |
|------|------|
| `backend/app/blueprints/pose_ws.py` | No existing WS route in the app, but spike 001 `server.py` is an exact data-path analog. Spike is the primary pattern source. |

---

## Metadata

**Analog search scope:** `backend/app/`, `frontend/src/`, `.planning/spikes/001-ws-roundtrip-latency/`
**Files read:** 18 (10 target files + spike server.py + spike index.html + auth.py + workout.py + VideoCard.test.tsx + test/setup.ts + extensions.py)
**Pattern extraction date:** 2026-05-27
