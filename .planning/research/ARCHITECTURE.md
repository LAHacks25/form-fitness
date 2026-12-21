# Architecture Research

**Domain:** Flask + TensorFlow real-time CV web app — production containerization
**Researched:** 2026-05-19
**Confidence:** HIGH (gunicorn, nginx, TF Hub, Flask all verified via Context7 official docs)

---

## Standard Architecture

### System Overview (Target State)

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         Browser (React SPA)                              │
│  Pages: Dashboard | Home | Login | Signup | Profile | WorkoutLogger      │
│  Components: DashBoxes | VideoFile | Data | ChatBot | AuthForm           │
└──────┬────────────────────────┬─────────────────┬────────────────────────┘
       │  fetch /api/*           │  MJPEG img src   │  EventSource SSE
       │  (nginx proxy)          │  /api/video_feed │  /api/pushup_data_stream
       ▼                         ▼                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                  nginx  (frontend container)                              │
│  serve /  → Vite static build (React SPA)                                │
│  proxy /api/ → http://backend:8000  (1 worker, keep_alive, no buffer)    │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │  HTTP/1.1 upstream (keepalive 1)
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│              gunicorn  (backend container, 1 gthread worker)             │
│                                                                          │
│  ┌───────────────┐  ┌──────────────────────────────────────────────┐    │
│  │  API Layer    │  │               Service Layer                   │    │
│  │  blueprints   │  │                                               │    │
│  │  /api/auth/*  │  │  CameraService   AuthService   WorkoutService│    │
│  │  /api/*       │  │  PoseService                                  │    │
│  └──────┬────────┘  └──────────┬───────────────────────────────────┘    │
│         │  calls                │  owns                                  │
│         ▼                       ▼                                        │
│  ┌───────────────────────────────────────────────────────────────────┐   │
│  │  Session Camera Registry  (dict: session_id → CameraWorker)       │   │
│  │  Background thread per active session                              │   │
│  │  Camera thread reads frames → PoseService → frame_queue            │   │
│  └──────────────────────────────┬────────────────────────────────────┘   │
│                                 │                                         │
│  ┌──────────────────────────────▼────────────────────────────────────┐   │
│  │  ML Layer                                                          │   │
│  │  Perceiver (MoveNet SavedModel, loaded once at app startup)        │   │
│  │  Exercise subclasses: Pushups | LegRaise | ShoulderPress           │   │
│  └───────────────────────────────────────────────────────────────────┘   │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │
                ┌──────────────────┼───────────────────────┐
                ▼                  ▼                        ▼
        ┌──────────────┐  ┌────────────────┐    ┌─────────────────────┐
        │  MongoDB     │  │  (env var)     │    │  Gemini API         │
        │  container   │  │  GEMINI_API_KEY│    │  (proxied through   │
        │  users +     │  │               │    │   backend, not       │
        │  workouts    │  └────────────────┘    │   browser-direct)   │
        └──────────────┘                        └─────────────────────┘
```

---

## Component Boundaries (Service Contracts)

### What Talks to What

| Caller | Callee | Contract |
|--------|--------|----------|
| Blueprint route handler | Service class method | Python function call; service raises `ServiceError` on failure |
| CameraService | Perceiver (ML) | `perceiver.detect(frame) → None`; `perceiver.collect(indices) → ndarray` |
| CameraService | Exercise subclass | `exercise.process(frame) → dict(grade, reps, ratio)` |
| Blueprint route handler | CameraService.get_frame() | Returns JPEG bytes or `None` if camera inactive |
| Blueprint route handler | CameraService.get_latest_data() | Returns `dict(grade, reps, ratio)` or `None` |
| AuthService | UserRepository | `find_by_email(email) → User | None`; `create_user(...) → User` |
| WorkoutService | WorkoutRepository | `get_workouts(user_id) → list[Workout]`; `save_workout(...) → Workout` |
| nginx | gunicorn backend | HTTP/1.1 `proxy_pass http://backend:8000`; upstream keepalive 1 |
| Frontend | nginx | Static SPA at `/`; proxied API at `/api/` |

### Service Layer Boundaries (Strict Rules)

```
Blueprint → Service → Repository → MongoDB
               ↑
        Pydantic validation lives at blueprint boundary, not inside services.
        Services receive validated Python objects (dataclasses or Pydantic models).
        Services never import Flask (no request, g, current_user inside services).
        Repositories are the only code that imports pymongo.
```

---

## Recommended Project Structure (Refactored Backend)

```
backend/
├── app/
│   ├── __init__.py               # App factory: loads model, wires extensions
│   ├── config.py                 # Pydantic BaseSettings (replaces current config.py)
│   ├── extensions.py             # bcrypt, login_manager singletons
│   │
│   ├── blueprints/
│   │   ├── auth.py               # /api/auth/* routes only (calls AuthService)
│   │   ├── camera.py             # /api/video_feed, /api/stop_camera, /api/send_string
│   │   └── workout.py            # /api/mongoget, /api/mongowrite (calls WorkoutService)
│   │
│   ├── services/
│   │   ├── auth_service.py       # register, login logic; no Flask imports
│   │   ├── camera_service.py     # session registry, per-session thread management
│   │   ├── workout_service.py    # CRUD logic; no Flask imports
│   │   └── pose_service.py       # thin wrapper: exercise selection, frame → dict
│   │
│   ├── repositories/
│   │   ├── user_repository.py    # pymongo calls for users collection
│   │   └── workout_repository.py # pymongo calls for workout documents
│   │
│   ├── schemas/                  # Pydantic input models (validation at boundaries)
│   │   ├── auth.py               # RegisterRequest, LoginRequest
│   │   └── workout.py            # WorkoutCreateRequest
│   │
│   └── models/
│       └── user.py               # User(UserMixin) — Flask-Login domain object
│
├── pose_estimation/              # No structural change needed here
│   ├── Perceiver.py
│   ├── exercises/
│   │   ├── Exercise.py
│   │   ├── pushups.py
│   │   ├── legraise.py
│   │   └── shoulderpress.py
│   └── utils/
│       ├── angle.py
│       └── drawer.py
│
├── models/                       # Baked MoveNet SavedModel (copied at Docker build)
│   └── movenet_singlepose_lightning_4/  # tf.saved_model format directory
│
├── gunicorn.conf.py              # gunicorn config (see below)
├── wsgi.py                       # gunicorn entrypoint: from app import create_app; app = create_app()
└── requirements.txt              # pin all deps (replaces environment.yml for Docker)
```

---

## Architectural Patterns

### Pattern 1: Camera Registry with Per-Session Background Thread

**What:** A `CameraService` singleton (held on `app` object via `create_app`) owns a dict `{session_id: CameraWorker}`. Each `CameraWorker` is a `threading.Thread` that continuously reads frames from OpenCV, runs `Exercise.process()`, and stores the latest JPEG and latest data in thread-safe queues.

**When to use:** Any time MJPEG streaming runs under a multi-threaded WSGI server. The generator in the Flask route (`gen_frames`) does NOT call OpenCV — it just reads from the queue. This decouples camera I/O from the HTTP worker thread.

**Why this works under gunicorn `gthread`:** The gunicorn worker handles the long-lived MJPEG response on a thread. The camera background thread feeds frames into a `queue.Queue(maxsize=2)`. The Flask generator dequeues and yields. No GIL contention on camera I/O.

**Trade-offs:** One camera device per user session (physically true — laptop has one webcam). The registry prevents re-opening the device on every request. Cleanup is via a `teardown` signal or explicit stop endpoint.

```python
# backend/app/services/camera_service.py
import threading
import queue
from typing import Optional
from dataclasses import dataclass, field

@dataclass
class CameraWorker:
    session_id: str
    exercise_name: str
    frame_queue: queue.Queue = field(default_factory=lambda: queue.Queue(maxsize=2))
    data_queue: queue.Queue = field(default_factory=lambda: queue.Queue(maxsize=10))
    _thread: Optional[threading.Thread] = field(default=None, init=False)
    _stop_event: threading.Event = field(default_factory=threading.Event, init=False)

    def start(self, perceiver, exercise_cls):
        self._thread = threading.Thread(target=self._run, args=(perceiver, exercise_cls), daemon=True)
        self._thread.start()

    def _run(self, perceiver, exercise_cls):
        import cv2
        cap = cv2.VideoCapture(0)
        exercise = exercise_cls(perceiver)
        try:
            while not self._stop_event.is_set():
                ret, frame = cap.read()
                if not ret:
                    break
                result = exercise.process(frame)
                # encode and drop oldest if full
                _, jpeg = cv2.imencode('.jpg', frame)
                try:
                    self.frame_queue.put_nowait(jpeg.tobytes())
                except queue.Full:
                    try:
                        self.frame_queue.get_nowait()
                    except queue.Empty:
                        pass
                    self.frame_queue.put_nowait(jpeg.tobytes())
                self.data_queue.put(result)
        finally:
            cap.release()

    def stop(self):
        self._stop_event.set()
        if self._thread:
            self._thread.join(timeout=3)

class CameraService:
    def __init__(self):
        self._workers: dict[str, CameraWorker] = {}
        self._lock = threading.Lock()

    def start_session(self, session_id: str, exercise_name: str, perceiver, exercise_map: dict) -> None:
        with self._lock:
            if session_id in self._workers:
                self._workers[session_id].stop()
            worker = CameraWorker(session_id=session_id, exercise_name=exercise_name)
            worker.start(perceiver, exercise_map[exercise_name])
            self._workers[session_id] = worker

    def get_frame(self, session_id: str) -> Optional[bytes]:
        worker = self._workers.get(session_id)
        if not worker:
            return None
        try:
            return worker.frame_queue.get(timeout=0.1)
        except queue.Empty:
            return None

    def get_latest_data(self, session_id: str) -> Optional[dict]:
        worker = self._workers.get(session_id)
        if not worker:
            return None
        result = None
        while not worker.data_queue.empty():
            try:
                result = worker.data_queue.get_nowait()
            except queue.Empty:
                break
        return result

    def stop_session(self, session_id: str) -> None:
        with self._lock:
            worker = self._workers.pop(session_id, None)
        if worker:
            worker.stop()
```

### Pattern 2: TF Model Baked Into Image, Loaded Once at `create_app`

**What:** During Docker build, download the MoveNet SavedModel into `backend/models/` (using a build-time `RUN` command with `TFHUB_CACHE_DIR`). At container startup, `create_app()` calls `tf.saved_model.load("models/movenet_singlepose_lightning_4")` once and stores the loaded module on `app.perceiver`. Services receive the perceiver as a constructor argument from the factory.

**Why:** TF Hub's runtime download requires outbound HTTPS at startup — breaks in air-gapped envs, adds 10-30s startup latency, and risks failure if tfhub.dev is unreachable. Baking eliminates this.

**How to download during build:**
```dockerfile
# In multi-stage builder step
RUN python -c "
import os
os.environ['TFHUB_CACHE_DIR'] = '/app/models'
import tensorflow_hub as hub
hub.load('https://tfhub.dev/google/movenet/singlepose/lightning/4')
"
```

**Loading at startup (app factory):**
```python
# backend/app/__init__.py
import tensorflow as tf
from .services.camera_service import CameraService

def create_app(config=None):
    app = Flask(__name__)
    # ... config, extensions ...

    # Load model once — shared across all requests in this worker
    model_path = app.config.get("MOVENET_MODEL_PATH", "models/movenet_singlepose_lightning_4")
    module = tf.saved_model.load(model_path)
    app.movenet_module = module  # stored on app, not a global

    app.camera_service = CameraService()

    # ... register blueprints ...
    return app
```

**gunicorn + preload_app:** With `--preload` (or `preload_app = True` in gunicorn.conf.py), the app factory runs **once** in the master process before forking. The TF model is loaded into memory once and the OS copy-on-write semantics mean workers share the model's read-only weights pages. This is the correct approach for a CPU-only, 1-worker deployment. For GPU, do NOT use preload — CUDA contexts are not fork-safe; load per worker instead.

### Pattern 3: Blueprint-Per-Feature with Application Service Pattern

**What:** Each Flask blueprint is a thin HTTP adapter. It deserializes the request (using Pydantic), calls a service method, and serializes the response. No business logic lives in the blueprint. Services are injected (from `current_app`) rather than imported as module globals.

**When to use:** Always — even small Flask apps. It makes services testable without HTTP.

**Pydantic at the boundary:**
```python
# backend/app/schemas/auth.py
from pydantic import BaseModel, EmailStr, field_validator

class RegisterRequest(BaseModel):
    email: EmailStr
    password: str

    @field_validator("password")
    @classmethod
    def password_min_length(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        return v

# backend/app/blueprints/auth.py
from flask import request, jsonify, current_app
from pydantic import ValidationError
from ..schemas.auth import RegisterRequest

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

@auth_bp.post("/register")
def register():
    try:
        body = RegisterRequest.model_validate(request.get_json(force=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()}), 422
    result = current_app.auth_service.register(body.email, body.password)
    return jsonify(result), 201
```

---

## Data Flow

### Real-Time Exercise Session (MJPEG + SSE)

```
User clicks "Start Recording" + selects exercise
    │
    ▼
POST /api/send_string  {"exercise": "pushups"}
    │  blueprint validates with ExerciseSelectRequest (Pydantic)
    ▼
CameraService.start_session(session_id, "pushups", app.movenet_module, exercise_map)
    │  spawns CameraWorker thread
    ▼
CameraWorker thread loop:
    cv2.VideoCapture(0).read() → raw frame
    exercise.process(frame):
        Perceiver.detect(frame) → keypoints (MoveNet inference)
        verify() + grade() + update_reps() → {grade, reps, ratio}
    cv2.imencode → jpeg bytes → frame_queue (maxsize=2, drops stale)
    result dict → data_queue

Meanwhile, React renders <img src="/api/video_feed">:
    GET /api/video_feed (long-lived request, held by gthread worker thread)
    gen_frames() generator: loops CameraService.get_frame(session_id)
    yields b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + jpeg + b"\r\n"
    Content-Type: multipart/x-mixed-replace; boundary=frame

Meanwhile, React opens EventSource("/api/pushup_data_stream"):
    GET /api/pushup_data_stream (long-lived SSE request, held by second gthread)
    generator: loops CameraService.get_latest_data(session_id), sleeps 0.1s
    yields "data: {json}\n\n"
    Content-Type: text/event-stream

nginx forwards both long-lived connections with:
    proxy_buffering off;
    proxy_read_timeout 3600s;
    chunked_transfer_encoding on;
```

### Authentication Flow

```
POST /api/auth/login  {"email": ..., "password": ...}
    │  Pydantic LoginRequest validates at blueprint
    ▼
AuthService.login(email, password)
    │  UserRepository.find_by_email(email) → User | None
    │  bcrypt.check_password_hash(user.password_hash, password)
    ▼
login_user(user)  → Flask-Login sets session cookie
    │
    ▼
200 {"user": {...}}
```

### Workout Persistence Flow

```
GET /api/workouts  (protected, @login_required)
    │
    ▼
WorkoutService.get_workouts(current_user.id)
    │  WorkoutRepository.find_by_user(user_id) → list[Workout]
    ▼
jsonify([workout.model_dump() for workout in workouts])

POST /api/workouts  {"title": ..., "date": ..., "exercises": [...]}
    │  Pydantic WorkoutCreateRequest validates
    ▼
WorkoutService.create_workout(current_user.id, body)
    │  WorkoutRepository.insert(user_id, workout_data)
    ▼
201 {"id": ..., "title": ...}
```

---

## gunicorn Configuration for MJPEG + SSE

This is the trickiest piece. Here is the full reasoning and recommended config.

### Why 1 Worker

MJPEG and SSE are long-lived streaming connections. Each open stream **holds a thread for its entire duration**. Under sync workers, 1 worker = 1 request at a time — MJPEG would block all other requests. Under gevent/eventlet, OpenCV's `VideoCapture.read()` is a blocking C extension call that does NOT yield to the greenlet scheduler — it will block all other greenlets in that worker.

**The correct model:**

- `worker_class = "gthread"` — each worker is a single process with multiple OS threads
- `workers = 1` — only 1 webcam device exists; multiple workers would each try to open `/dev/video0`
- `threads = 4` — 4 concurrent threads per worker: 1 for MJPEG, 1 for SSE, 1-2 for normal API requests
- `timeout = 0` — streaming connections must never time out (gunicorn's default 30s worker timeout kills streams)

The camera background thread (spawned by `CameraService`) is a **daemon thread inside the worker process**, separate from gunicorn's request threads. It runs continuously and feeds the queues.

**Do NOT use:**
- `worker_class = "gevent"` — OpenCV blocking calls block the event loop
- `worker_class = "eventlet"` — same reason
- `workers > 1` — multiple processes cannot share one camera device or one in-memory CameraService registry

### gunicorn.conf.py

```python
# backend/gunicorn.conf.py
import os

bind = "0.0.0.0:8000"
worker_class = "gthread"
workers = 1           # single process: one webcam, one in-memory camera registry
threads = 4           # MJPEG thread + SSE thread + API threads
timeout = 0           # CRITICAL: disable worker timeout for streaming connections
keepalive = 5
preload_app = True    # load TF model once in master, share via CoW fork (CPU only)

# Logging
accesslog = "-"
errorlog = "-"
loglevel = "info"

# Memory safety for long-running process
max_requests = 0           # don't recycle worker (would kill camera threads)
worker_tmp_dir = "/dev/shm"  # use shared memory for heartbeat (faster in Docker)
```

**timeout = 0 rationale:** gunicorn's worker timeout kills a worker if it hasn't responded to the heartbeat within `timeout` seconds. A streaming MJPEG response never "finishes" — it runs until the client disconnects. Setting `timeout = 0` disables the watchdog entirely for this single-worker setup. If you later add non-streaming workers, use a separate gunicorn instance or set a very high timeout (3600).

---

## nginx Configuration for MJPEG + SSE

```nginx
# frontend/nginx/nginx.conf
server {
    listen 80;
    server_name _;

    # --- Serve React SPA ---
    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # --- Proxy API to gunicorn backend ---
    location /api/ {
        proxy_pass http://backend:8000;

        # Standard proxy headers
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;

        # CRITICAL for streaming: disable nginx response buffering
        # Without this, nginx buffers the entire MJPEG/SSE response
        # in memory before sending to client — stream never arrives.
        proxy_buffering off;
        proxy_cache off;

        # Long-lived connections: MJPEG and SSE stay open for minutes
        # Default 60s timeout will kill them. Set to 1 hour.
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;

        # HTTP/1.1 required for chunked transfer (MJPEG boundary protocol)
        proxy_http_version 1.1;

        # Keep upstream connection alive (reduces handshake overhead)
        proxy_set_header Connection "";
    }

    # --- SSE-specific location (additional header for EventSource compatibility) ---
    location /api/pushup_data_stream {
        proxy_pass http://backend:8000;
        proxy_set_header Host $host;
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 3600s;
        proxy_http_version 1.1;
        proxy_set_header Connection "";

        # Tell nginx to honor the X-Accel-Buffering header from Flask
        # Flask SSE route should send: response.headers['X-Accel-Buffering'] = 'no'
        add_header Cache-Control "no-cache";
        add_header Content-Type "text/event-stream";
    }
}
```

**X-Accel-Buffering header:** nginx respects a `X-Accel-Buffering: no` response header from the upstream application. Setting `proxy_buffering off` in nginx config is sufficient, but Flask SSE routes should also add this header as a belt-and-suspenders measure for any intermediate proxy.

---

## Multi-Stage Docker Build

### Backend Image (Python + TF + OpenCV + Baked Model)

**Base image decision:** Use `tensorflow/tensorflow:2.19.0` (CPU-only tag, not `-gpu`) as the builder stage. It ships a compatible Python 3.10, CUDA-free runtime, and pre-built TF wheels. Use it as the runtime stage too — it is not "slim" (~1.5 GB) but attempting to install TF + OpenCV into `python:3.10-slim` requires manual apt dependency resolution (libgl1, libglib2.0, libsm6, etc.) and is error-prone.

**Alternative:** `python:3.10-slim` + hand-installed deps works but adds ~30 lines of Dockerfile and often breaks on libGL version mismatches with headless OpenCV. Not worth it for this project.

**Micromamba:** Only worth it if you need conda-forge packages not on PyPI. All required packages (tensorflow, opencv-python-headless, flask, etc.) are on PyPI. Skip micromamba; use pip.

**OpenCV variant:** Use `opencv-python-headless` (not `opencv-python`) in Docker. The headless variant omits Qt/GTK GUI dependencies that are unused in a server context and would require additional apt packages.

```dockerfile
# backend/Dockerfile

# ─── Stage 1: model download ───────────────────────────────────────────
FROM tensorflow/tensorflow:2.19.0 AS model-downloader
WORKDIR /models
ENV TFHUB_CACHE_DIR=/models

# Download MoveNet Lightning v4 SavedModel at build time
# This bakes the weights into the image layer — no runtime TF Hub fetch
RUN python -c "\
import os; \
os.environ['TFHUB_CACHE_DIR'] = '/models'; \
import tensorflow_hub as hub; \
hub.load('https://tfhub.dev/google/movenet/singlepose/lightning/4'); \
print('MoveNet downloaded successfully')"

# ─── Stage 2: dependency builder ───────────────────────────────────────
FROM tensorflow/tensorflow:2.19.0 AS builder
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# ─── Stage 3: runtime ──────────────────────────────────────────────────
FROM tensorflow/tensorflow:2.19.0
WORKDIR /app

# Copy installed packages from builder (avoids re-downloading)
COPY --from=builder /usr/local/lib/python3.10/dist-packages /usr/local/lib/python3.10/dist-packages
COPY --from=builder /usr/local/bin /usr/local/bin

# Copy baked model
COPY --from=model-downloader /models /app/models
ENV TFHUB_CACHE_DIR=/app/models

# Copy application source
COPY . .

# Non-root user for security
RUN useradd -m appuser && chown -R appuser /app
USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/ping')"

CMD ["gunicorn", "--config", "gunicorn.conf.py", "wsgi:app"]
```

**requirements.txt (key pins):**
```
flask==3.1.*
flask-login==0.6.*
flask-bcrypt==1.0.*
pymongo[srv]==4.9.*
pydantic[email]==2.9.*
gunicorn==23.*
opencv-python-headless==4.10.*
tensorflow==2.19.*
tensorflow-hub==0.16.*
certifi
python-dotenv
```

### Frontend Image (Vite Build → nginx)

```dockerfile
# frontend/Dockerfile

# ─── Stage 1: build React app ──────────────────────────────────────────
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --prefer-offline
COPY . .
RUN npm run build          # outputs to /app/dist

# ─── Stage 2: nginx runtime ────────────────────────────────────────────
FROM nginx:1.27-alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
    CMD wget -qO- http://localhost:80/ || exit 1
```

### docker-compose.yml

```yaml
services:
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    env_file: ./backend/.env
    environment:
      FLASK_ENV: production
      MOVENET_MODEL_PATH: /app/models
    # Camera device access (host webcam passthrough)
    devices:
      - /dev/video0:/dev/video0
    depends_on:
      mongo:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/ping')"]
      interval: 30s
      timeout: 10s
      start_period: 45s   # allow time for TF model load
      retries: 3

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    ports:
      - "80:80"
    depends_on:
      backend:
        condition: service_healthy

  mongo:
    image: mongo:7
    volumes:
      - mongo_data:/data/db
    healthcheck:
      test: ["CMD", "mongosh", "--eval", "db.adminCommand('ping')"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  mongo_data:
```

**Camera device passthrough note:** `devices: [/dev/video0:/dev/video0]` maps the host webcam into the backend container. This requires the Docker host (laptop) to have the webcam accessible at `/dev/video0` (Linux) or via video passthrough (macOS — see limitations below).

**macOS limitation:** Docker Desktop on macOS does not expose `/dev/video0` from the host to containers. The webcam pipeline will only work when running the backend natively on macOS during development. The Docker setup is the production/deployment target (Linux server). Document this in `.env.example` with a `CAMERA_DEVICE` env var that defaults to `0` for local dev and can be overridden.

---

## Build Order (Refactor Before Docker)

Build order matters because Docker work on top of a messy codebase just containerizes the mess.

### Recommended Order

```
Phase 1: Service Layer Refactor (no Docker yet)
    ├── Extract CameraService (camera lifecycle — eliminates global cam)
    ├── Extract AuthService + UserRepository
    ├── Extract WorkoutService + WorkoutRepository
    ├── Add Pydantic schemas at blueprint boundaries
    ├── Move Perceiver load into app factory
    └── All existing functionality verified working with `python run.py`

Phase 2: Security Hardening (no Docker yet)
    ├── Fix CORS: restrict origins
    ├── Cookie flags: HTTPOnly, SameSite=Lax, Secure
    ├── Fail-fast on missing SECRET_KEY
    ├── Remove Auth0 SDK
    └── Fix active bugs (search filter, duplicate routes, etc.)

Phase 3: Docker + gunicorn
    ├── Write requirements.txt (from conda environment.yml)
    ├── Write gunicorn.conf.py
    ├── Write backend/Dockerfile (multi-stage with model bake)
    ├── Write frontend/Dockerfile (Vite → nginx)
    ├── Write nginx/nginx.conf (proxy_buffering off, long timeouts)
    ├── Write docker-compose.yml
    ├── Write .env.example
    └── Verify `docker compose up` brings app up end-to-end

Phase 4: Frontend (UI revamp) — parallel or after Phase 3
```

**Why refactor before Docker:** Baking a module-global `cam` and a runtime TF Hub fetch into a Docker image just makes them harder to debug. The service layer refactor changes `create_app()` structure in ways that directly affect gunicorn's `preload_app` behavior. Do it first.

**Why Docker before frontend:** The containerization milestone is the deployment deliverable. UI changes are iterative. Getting `docker compose up` working validates the whole architecture.

---

## Scalability Considerations

| Concern | Current (single-user dev) | Docker single host | Multi-user future |
|---------|--------------------------|-------------------|-------------------|
| Camera streams | 1 stream, global state | 1 stream, registry | Queue/reservation system (out of scope) |
| TF model memory | Loaded each Camera ctor | Loaded once, shared CoW | Already solved — shared module |
| DB connections | pymongo per-request | pymongo connection pool | Already solved with pymongo pooling |
| gunicorn workers | N/A (dev server) | 1 worker, 4 threads | Cannot scale horizontally (1 camera) |

---

## Anti-Patterns to Avoid

### Anti-Pattern 1: Global `cam` and `exercise` module variables

**What people do:** `cam = None; exercise = "pushups"` at module scope in `routes.py`, mutated by route handlers.
**Why it's wrong:** Not thread-safe. Two concurrent requests corrupt each other's camera state. gunicorn `gthread` with 4 threads will race on these.
**Do this instead:** `CameraService` registry keyed by session_id, with a `threading.Lock` protecting the registry dict.

### Anti-Pattern 2: Instantiating Perceiver inside Camera `__init__`

**What people do:** `self.perceiver = Perceiver()` inside `Camera.__init__()`, which calls `hub.load()` at construction time.
**Why it's wrong:** Every new `Camera()` instance triggers a TF Hub network call. In Docker with baked weights, this still does a filesystem scan and TF graph tracing on every instance creation. Slow, and wastes memory if multiple Exercise objects are created.
**Do this instead:** Load `Perceiver` (with its model) once at `create_app()`, pass the already-loaded module as a constructor argument to `CameraService`, then inject into `CameraWorker`.

### Anti-Pattern 3: gevent/eventlet worker with OpenCV

**What people do:** Use `--worker-class gevent` to handle concurrent SSE/MJPEG connections, reasoning that gevent's cooperative multitasking will handle streaming efficiently.
**Why it's wrong:** `cv2.VideoCapture.read()` is a blocking C extension that does not yield to gevent's greenlet scheduler. One camera read blocks all other greenlets in the worker process, including the event loop. The entire server stalls during each frame read (~33ms at 30fps, 100% of the time).
**Do this instead:** `gthread` worker with background thread for camera I/O (never blocks the gunicorn request threads).

### Anti-Pattern 4: `proxy_buffering on` in nginx for MJPEG/SSE

**What people do:** Leave nginx at default (`proxy_buffering on`) and wonder why the video feed never appears or appears seconds delayed.
**Why it's wrong:** nginx buffers the entire upstream response before forwarding to the client. MJPEG is an infinite multipart stream — nginx buffers forever, client gets nothing.
**Do this instead:** `proxy_buffering off` in the `/api/` location block. Also set `proxy_read_timeout 3600s` or the 60s default will close the upstream connection every minute.

### Anti-Pattern 5: Multiple gunicorn workers for a single-camera app

**What people do:** Set `--workers 4` following the standard `2*CPU+1` formula.
**Why it's wrong:** Each worker is a separate process with its own `CameraService` registry. Worker 1 might start the camera; the MJPEG request hits worker 2 which has no camera started. State is not shared across OS processes.
**Do this instead:** `workers = 1`, `threads = 4`. One process, multiple threads, shared `CameraService`.

---

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| MongoDB | `pymongo.MongoClient` pool, injected via `current_app.mongo_client` | Keep in `create_app`; no change from current |
| Gemini API | Move from browser-direct to Flask proxy endpoint `/api/chat` | Required — API key must not be in browser |
| TF Hub (build-time only) | `hub.load()` in Dockerfile `RUN` step | Network needed at build, not at runtime |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| Blueprint ↔ Service | Direct Python method call | Services never import Flask; blueprints import services |
| Service ↔ Repository | Direct Python method call | Repositories are the only pymongo callers |
| CameraService ↔ CameraWorker | `threading.Queue` | Thread-safe; no locks needed for queue operations |
| CameraWorker ↔ Perceiver | Synchronous method call in camera thread | Already isolated; safe since single thread |
| gunicorn worker ↔ camera thread | `queue.Queue` (frame_queue, data_queue) | Decoupling of camera I/O from HTTP serving |

---

## Sources

- Gunicorn worker types and `gthread` configuration: Context7 `/benoitc/gunicorn` (HIGH confidence)
- Gunicorn `preload_app` and Docker deployment: Context7 `/benoitc/gunicorn` docs/content/guides/docker.md (HIGH confidence)
- TF Hub `TFHUB_CACHE_DIR` and SavedModel caching: Context7 `/tensorflow/docs` hub/caching.md (HIGH confidence)
- TF SavedModel `tf.saved_model.load`: Context7 `/tensorflow/docs` (HIGH confidence)
- MoveNet Hub URL and loading pattern: Context7 `/tensorflow/docs` hub/tutorials/movenet.ipynb (HIGH confidence)
- nginx `proxy_buffering off`, `proxy_read_timeout`: Context7 `/websites/nginx_en` (HIGH confidence)
- nginx `X-Accel-Buffering` header for SSE: Context7 `/websites/nginx_en` (HIGH confidence)
- Flask `stream_with_context` and streaming response: Context7 `/websites/flask_palletsprojects_en_stable` (HIGH confidence)
- Flask application factory and blueprint patterns: Context7 `/websites/flask_palletsprojects_en_stable` (HIGH confidence)
- Pydantic `model_validate` and `model_validate_json`: Context7 `/pydantic/pydantic` (HIGH confidence)
- `tensorflow/tensorflow:2.19.0` Docker base image: Context7 `/tensorflow/docs` install/docker.md (HIGH confidence)
- gunicorn `timeout = 0` for streaming: Context7 docs + gunicorn design documentation (HIGH confidence)

---

*Architecture research for: Flask + TensorFlow real-time CV web app (production containerization)*
*Researched: 2026-05-19*
