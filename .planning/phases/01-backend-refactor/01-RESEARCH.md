# Phase 1: Backend Refactor - Research

**Researched:** 2026-05-19
**Domain:** Flask service-layer refactor, CameraService registry, pydantic validation, threading.Queue, MoveNet load-once pattern, TypeScript strict mode
**Confidence:** HIGH

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| REF-01 | Replace module-level `global cam` / `global exercise` with a `CameraService` registry keyed by session/user | CameraService pattern documented with concrete code; lock + dict design confirmed |
| REF-02 | Each camera lifecycle runs in a `daemon=True` background thread; HTTP routes only read from `queue.Queue` | CameraWorker thread + queue.Queue(maxsize=2) pattern fully specified |
| REF-03 | MoveNet loads exactly once in `create_app()`, stored on `app`, injected into services | Load-once pattern in app factory confirmed; Perceiver constructor refactor specified |
| REF-04 | Backend restructured into blueprints / services / repositories / schemas layers | Target file tree specified with every file path and responsibility |
| REF-05 | Auth, workout, pose logic in `AuthService`, `WorkoutService`, `PoseService` | Concrete module specs; zero-Flask-import rule documented |
| REF-06 | Pydantic validates every API input at blueprint boundary; `ValidationError` → HTTP 422 | Pattern confirmed: `model_validate` + global error handler; pydantic 2.11.7 already installed |
| REF-07 | Remove redundant `perceiver.detect()` in `pushups.update_reps()` | Exact line identified: `pushups.py` line 82; fix is one-line delete |
| REF-08 | `/api/auth/profile` AttributeError fix for `username` | Exact line identified: `auth_routes.py` line 95; fix mirrors `check_auth` pattern on line 128 |
| REF-09 | `LogoutButton` missing `await` fix | Exact line: `LogoutButton.tsx` line 12; one-character fix |
| REF-10 | Duplicate `/dashboard` route removed from `App.tsx` | Exact line: `App.tsx` line 20; delete that `<Route>` |
| REF-11 | Search filter bug: `workouts.map` → `filtered.map` | Exact line: `workoutlogger.tsx` line 166; one-word fix |
| REF-12 | Rename `/api/pushup_data_stream` → `/api/exercise_data_stream`; update all callers | One caller: `Data.tsx` line 25; nginx config note for Phase 3 |
| REF-13 | `"strict": true` already set in `tsconfig.app.json`; no `any` types detected in current codebase | `tsc --noEmit` runs clean; TS work is confirm-and-document, not fix |
</phase_requirements>

---

## Summary

Phase 1 converts a hackathon-velocity Flask backend from module-global camera state into a clean service-layer architecture. The two highest-impact structural changes are: (1) replacing `global cam` / `global exercise` in `routes.py` with a `CameraService` singleton on the `app` object, and (2) loading the MoveNet `Perciever` once in `create_app()` instead of constructing a new one per `Camera.__init__()` call. Both changes are prerequisites for gunicorn multi-threading in Phase 3.

The four bug fixes are mechanical one-liners confirmed by direct code read. The TypeScript strict-mode requirement is already satisfied: `tsconfig.app.json` has `"strict": true` and `tsc --noEmit` compiles clean. The only TS work is renaming the SSE endpoint URL in `Data.tsx` (REF-12) and removing the `initialWorkouts` dead-code constant from `workoutlogger.tsx` as a cleanup.

The service layer is deliberately lean: no abstract base classes, no dependency injection framework. Target new code volume is approximately 250 lines across 8 new files. Each refactored route handler must be under 15 lines. Existing `pose_estimation/` package requires no structural changes — it receives the pre-loaded perceiver via constructor injection.

**Primary recommendation:** Split execution into three sequential plan files — (A) 4 bug fixes + TS cleanup (no service layer risk), (B) CameraService + MoveNet load-once + endpoint rename, (C) service-layer restructure + pydantic schemas + 422 handler. Ship A first so bugs are fixed and green before the larger refactor begins.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Camera lifecycle (open/read/close) | Backend — CameraService daemon thread | — | OpenCV C-extension; must live in a real OS thread, never in a Flask request handler |
| MJPEG streaming | Backend — Flask blueprint response generator | CameraService frame_queue | Generator only reads from queue; never touches OpenCV |
| SSE data streaming | Backend — Flask blueprint response generator | CameraService data_queue | Same decoupling; generator polls queue, sleeps briefly |
| MoveNet inference | Backend — pose_estimation/Perceiver | CameraWorker (caller) | Inference is CPU-bound; runs in camera daemon thread, not in request thread |
| Exercise selection routing | Backend — CameraService.start_session() | camera blueprint | State held in service, not in module global |
| Auth (login / register / logout) | Backend — AuthService + UserRepository | auth blueprint (HTTP adapter) | Session state managed by Flask-Login; business logic extracted to service |
| Workout CRUD | Backend — WorkoutService + WorkoutRepository | workout blueprint | pymongo calls isolated to repository |
| Input validation (API boundary) | Backend — pydantic schemas at blueprint boundary | `@app.errorhandler(ValidationError)` | FastAPI-style: validate before service call, 422 on failure |
| TypeScript types | Frontend — static compilation | — | Already clean; no runtime tier involved |

---

## Standard Stack

### Core (already installed in Conda env)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Flask | 3.1.0 | HTTP framework | Already installed [VERIFIED: environment.yml] |
| pydantic | 2.11.7 | Input validation at blueprint boundary | Already installed in active Python env [VERIFIED: pip show pydantic] |
| threading (stdlib) | Python 3.10 stdlib | Per-session daemon threads for camera | No extra dep; GIL is irrelevant — camera thread is mostly C-extension time |
| queue (stdlib) | Python 3.10 stdlib | Thread-safe frame / data exchange | Bounded `Queue(maxsize=2)` for frames, `Queue(maxsize=10)` for data |
| flask-login | 0.6.x | Session management | Already installed [VERIFIED: environment.yml pip section] |
| flask-bcrypt | 1.0.x | Password hashing | Already installed [VERIFIED: environment.yml pip section] |
| pymongo | 4.x | MongoDB driver | Already installed [VERIFIED: environment.yml pip section] |

### Supporting (needed in Phase 1 but not yet pinned)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| pydantic[email] | >=2.x | EmailStr validator for RegisterRequest | Add `email-validator` to environment.yml when wiring REF-06 |
| gunicorn | 23.x+ | Production WSGI server | Not needed until Phase 3 but add to environment.yml now so requirements.txt generation in Phase 3 is clean |

### What Does NOT Need to Change
| Item | Rationale |
|------|-----------|
| `pose_estimation/` package structure | No refactor needed — inject perceiver via constructor, keep Perciever class intact |
| `Perciever` class name typo | Keep the existing misspelling during Phase 1; rename is a mechanical global find-replace that can be deferred to avoid merge conflicts with other changes |
| `frontend/` TS config | `"strict": true` already set in `tsconfig.app.json`; `tsc` compiles clean; no `any` found |
| `camera.py` Camera class | This file is deleted or deprecated after CameraService lands; do not refactor it — move its logic into CameraWorker |

**No new pip installs required for Phase 1 backend.** `pydantic` 2.11.7 is already available. `email-validator` is the only potential addition.

---

## Package Legitimacy Audit

No new packages are installed in Phase 1. All libraries used are Python stdlib (`threading`, `queue`, `dataclasses`) or already present in the Conda environment (`pydantic`, `flask`, etc.).

| Package | Source | Status |
|---------|--------|--------|
| pydantic 2.11.7 | Already in Conda env | Approved [VERIFIED: pip show pydantic] |
| threading | Python 3.10 stdlib | No audit needed |
| queue | Python 3.10 stdlib | No audit needed |
| email-validator | Required by pydantic[email] | [ASSUMED] — verify via `pip index versions email-validator` before adding |

**Packages removed:** none.
**Suspicious packages:** none.

---

## Architecture Patterns

### System Architecture Diagram

```
Browser (React SPA)
    │  fetch /api/auth/*                 │  EventSource
    │  fetch /api/mongoget               │  /api/exercise_data_stream
    │  fetch /api/send_string            │
    │                                    │  <img src="/api/video_feed">
    ▼                                    ▼
Flask (blueprints — thin HTTP adapters)
    auth.py          camera.py       workout.py
       │                 │                │
       ▼                 ▼                ▼
    AuthService    CameraService    WorkoutService
       │            ┌───────────────────┐     │
       │            │ session_id →      │     │
       │            │ CameraWorker      │     │
       │            │  (daemon thread)  │     │
       │            │  [frame_queue]    │     │
       │            │  [data_queue]     │     │
       │            └───────────────────┘     │
       │                     │                │
       ▼                     ▼                ▼
  UserRepository        Perceiver        WorkoutRepository
    (pymongo)          (MoveNet —           (pymongo)
                    loaded once in
                     create_app())
       │                                     │
       └──────────────────┬──────────────────┘
                          ▼
                    MongoDB Atlas
```

### Recommended Project Structure (Target State After Phase 1)

```
backend/
├── app/
│   ├── __init__.py               # create_app(): load Perceiver once, wire extensions, register blueprints
│   ├── config.py                 # Config class (existing, no change needed in Phase 1)
│   ├── extensions.py             # bcrypt, login_manager singletons (new — extracted from __init__)
│   │
│   ├── blueprints/
│   │   ├── __init__.py           # empty
│   │   ├── auth.py               # /api/auth/* (was auth_routes.py)
│   │   ├── camera.py             # /api/video_feed, /api/stop_camera, /api/send_string, /api/exercise_data_stream
│   │   └── workout.py            # /api/mongoget, /api/mongowrite (new split from routes.py)
│   │
│   ├── services/
│   │   ├── __init__.py           # empty
│   │   ├── auth_service.py       # register(), login() — no Flask imports
│   │   ├── camera_service.py     # CameraService + CameraWorker — owns session registry
│   │   ├── workout_service.py    # get_workouts(), save_workout() — no Flask imports
│   │   └── pose_service.py       # thin: exercise_map dict, exercise_cls_for(name)
│   │
│   ├── repositories/
│   │   ├── __init__.py           # empty
│   │   ├── user_repository.py    # find_by_email(), create_user(), find_by_id()
│   │   └── workout_repository.py # find_by_user(), insert_workout()
│   │
│   ├── schemas/
│   │   ├── __init__.py           # empty
│   │   ├── auth.py               # RegisterRequest, LoginRequest
│   │   ├── camera.py             # ExerciseSelectRequest
│   │   └── workout.py            # WorkoutCreateRequest
│   │
│   └── models/
│       ├── __init__.py           # empty
│       └── user.py               # User(UserMixin) — moved from user_model.py
│
├── pose_estimation/              # NO CHANGES to this package in Phase 1
│   ├── Perceiver.py              # Perciever class — hub.load() REMOVED from __init__; receives loaded module
│   └── exercises/
│       ├── Exercise.py
│       ├── pushups.py            # REF-07: delete line 82 (redundant detect call)
│       ├── legraise.py
│       └── shoulderpress.py
│
├── camera.py                     # DEPRECATED — logic moves to CameraWorker in camera_service.py
├── config.py                     # No change in Phase 1
├── run.py                        # No change (calls create_app())
└── environment.yml               # Add email-validator to pip section
```

### Pattern 1: CameraService Singleton + CameraWorker Daemon Thread

**What:** A `CameraService` object is created once in `create_app()` and attached to `app.camera_service`. It owns a dict `{session_id: CameraWorker}` protected by a `threading.Lock`. Each `CameraWorker` is a `daemon=True` thread that runs the OpenCV loop and pushes results into two bounded queues.

**Why daemon=True:** If gunicorn worker exits unexpectedly, daemon threads die with it — no orphaned processes holding the camera device.

**Why maxsize=2 for frame_queue:** Caps memory use. Camera thread drops the oldest frame if consumer is slow (MJPEG client is fast enough; the drop is invisible).

**Why maxsize=10 for data_queue:** SSE consumer reads the latest value and discards history; the larger buffer prevents losing any rep event if the consumer lags for a second.

**Source:** `[CITED: .planning/research/ARCHITECTURE.md Pattern 1]`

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
    _stop_event: threading.Event = field(default_factory=threading.Event)
    _thread: Optional[threading.Thread] = field(default=None)

    def start(self, perceiver, exercise_cls):
        self._thread = threading.Thread(
            target=self._run, args=(perceiver, exercise_cls), daemon=True
        )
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
                frame = cv2.flip(frame, 1)
                result = exercise.process(frame)
                # encode JPEG
                _, jpeg = cv2.imencode('.jpg', frame)
                jpeg_bytes = jpeg.tobytes()
                # drop oldest frame if queue is full (never block camera thread)
                try:
                    self.frame_queue.put_nowait(jpeg_bytes)
                except queue.Full:
                    try:
                        self.frame_queue.get_nowait()
                    except queue.Empty:
                        pass
                    self.frame_queue.put_nowait(jpeg_bytes)
                # data queue: block briefly; exercises emit at camera rate, consumer is slower
                try:
                    self.data_queue.put_nowait(result)
                except queue.Full:
                    pass  # drop stale data; SSE consumer always wants latest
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

    def start_session(
        self,
        session_id: str,
        exercise_name: str,
        perceiver,
        exercise_map: dict,
    ) -> None:
        with self._lock:
            existing = self._workers.pop(session_id, None)
        if existing:
            existing.stop()  # stop outside lock to avoid deadlock on join
        worker = CameraWorker(session_id=session_id, exercise_name=exercise_name)
        exercise_cls = exercise_map[exercise_name]
        worker.start(perceiver, exercise_cls)
        with self._lock:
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
        while True:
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

**Source:** Pattern adapted from `[CITED: .planning/research/ARCHITECTURE.md Pattern 1]` + direct codebase read of `camera.py`.

### Pattern 2: MoveNet Load-Once in create_app()

**What:** Remove `hub.load(...)` from `Perciever.__init__()`. Pass the already-loaded module as a constructor argument. Load once in `create_app()`, attach to `app.movenet_module`.

**Why preload matters:** With `preload_app = True` in `gunicorn.conf.py` (Phase 3), the model is loaded in the master process and shared via OS copy-on-write. Workers never duplicate the 1.5 GB model in RAM. For Phase 1 dev (`python run.py`), the benefit is that reopening the camera does not re-trigger a TF Hub download.

**Perciever refactor** (minimal change):
```python
# backend/pose_estimation/Perceiver.py  — AFTER refactor
import tensorflow as tf
import cv2
import numpy as np

class Perciever:
    def __init__(self, model_module):
        # model_module: already-loaded tf.saved_model module, passed from create_app()
        self._module = model_module
        self.input_size = 192
        self.keypoints = None

    def detect(self, frame):
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        resized = tf.image.resize_with_pad(
            tf.expand_dims(rgb, axis=0), self.input_size, self.input_size
        )
        arr = resized.numpy().astype(np.int32)
        marked = self._module.signatures['serving_default'](tf.constant(arr))
        self.keypoints = marked['output_0'].numpy()
        return self

    def collect(self, indices, frameShape=None):
        if self.keypoints is None:
            raise Exception('Must detect keypoints first.')
        selected = [self.keypoints[0, 0, idx] for idx in indices]
        selected = np.array(selected)
        if frameShape:
            h, w = frameShape[:2]
            selected[:, 0] *= h
            selected[:, 1] *= w
        return selected
```

**create_app() with model load:**
```python
# backend/app/__init__.py  — AFTER refactor (key additions)
import tensorflow_hub as hub
from .services.camera_service import CameraService
from pose_estimation.Perceiver import Perciever
from pose_estimation.exercises.pushups import Pushups
from pose_estimation.exercises.legraise import LegRaise
from pose_estimation.exercises.shoulderpress import ShoulderPress

EXERCISE_MAP = {
    'pushups': Pushups,
    'legraise': LegRaise,
    'shoulderpress': ShoulderPress,
}

def create_app():
    app = Flask(__name__)
    app.config.from_object('config.Config')

    # ... mongo, bcrypt, login_manager setup (unchanged) ...

    # Load MoveNet once — not per-camera-open
    model_path = app.config.get(
        'MOVENET_MODEL_PATH',
        'https://tfhub.dev/google/movenet/singlepose/lightning/4'
    )
    movenet_module = hub.load(model_path)     # Phase 3 will bake model locally
    app.perceiver = Perciever(movenet_module)  # one Perciever instance for app lifetime
    app.exercise_map = EXERCISE_MAP
    app.camera_service = CameraService()

    # ... register blueprints ...
    return app
```

**Source:** `[CITED: .planning/research/ARCHITECTURE.md Pattern 2]`

**Phase 1 vs Phase 3 distinction:** In Phase 1, `hub.load()` still calls TF Hub over HTTPS (dev is fine with network). The `MOVENET_MODEL_PATH` config key is a seam: Phase 3 overrides it to a local baked path via env var. No Phase 1 code needs to change for Phase 3 to work.

### Pattern 3: Blueprint → Service → Repository with Pydantic at Boundary

**Route handler shape (< 15 lines, zero Flask imports in service):**

```python
# backend/app/blueprints/auth.py
from flask import Blueprint, request, jsonify, current_app
from pydantic import ValidationError
from ..schemas.auth import RegisterRequest

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')

@auth_bp.post('/register')
def register():
    body = RegisterRequest.model_validate(request.get_json(force=True) or {})
    result = current_app.auth_service.register(body.email, body.password)
    return jsonify(result), 201
```

**Note:** With a global `@app.errorhandler(ValidationError)`, the `try/except` inside the route handler is not needed — the error handler catches it. The blueprint handler is 3 lines of real logic.

**Global 422 error handler (registered in create_app()):**
```python
# backend/app/__init__.py
from pydantic import ValidationError

@app.errorhandler(ValidationError)
def handle_pydantic_error(exc):
    return jsonify({"errors": exc.errors(include_url=False)}), 422
```

**Source:** `[CITED: .planning/research/PITFALLS.md Pitfall 9]`, `[CITED: .planning/research/ARCHITECTURE.md Pattern 3]`

**Schema definitions:**
```python
# backend/app/schemas/auth.py
from pydantic import BaseModel, EmailStr, field_validator

class RegisterRequest(BaseModel):
    email: EmailStr
    password: str

    @field_validator('password')
    @classmethod
    def password_min_length(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError('Password must be at least 8 characters')
        return v

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

# backend/app/schemas/camera.py
from pydantic import BaseModel
from typing import Literal

class ExerciseSelectRequest(BaseModel):
    message: Literal['pushups', 'legraise', 'shoulderpress']

# backend/app/schemas/workout.py
from pydantic import BaseModel
from typing import List

class ExerciseEntry(BaseModel):
    exercise: str
    sets: int
    reps: int

class WorkoutCreateRequest(BaseModel):
    title: str
    date: str
    exercises: List[ExerciseEntry] = []
```

### Pattern 4: Session ID Source (Phase 1 Interim Strategy)

**Problem:** `CameraService` is keyed by `session_id`. In Phase 2 `@login_required` will be added to camera endpoints (SEC-07). In Phase 1, those endpoints are not yet protected.

**Phase 1 interim approach:** Use a stable anonymous session identifier. Flask's session cookie is always set (Flask-Login assigns it even for anonymous users). Use `session.get('_id', 'anon')` or a simpler approach: since this is a single-user dev app and `workers=1` is the Phase 3 config, use the string `'default'` as the session_id in Phase 1. This is explicitly a temporary seam.

**Concrete implementation:**
```python
# backend/app/blueprints/camera.py  — Phase 1 version
from flask import Blueprint, Response, current_app, session, stream_with_context
import json, time

camera_bp = Blueprint('camera', __name__)

def _session_id() -> str:
    # Phase 1: single-user; Phase 2: replace with str(current_user.id)
    return 'default'

@camera_bp.get('/api/video_feed')
def video_feed():
    def gen_frames():
        while True:
            jpeg = current_app.camera_service.get_frame(_session_id())
            if jpeg is None:
                continue
            yield (b'--frame\r\nContent-Type: image/jpeg\r\n\r\n' + jpeg + b'\r\n')
    return Response(gen_frames(), mimetype='multipart/x-mixed-replace; boundary=frame')

@camera_bp.get('/api/exercise_data_stream')
def exercise_data_stream():
    def event_stream():
        while True:
            data = current_app.camera_service.get_latest_data(_session_id())
            if data is not None:
                yield f'data: {json.dumps(data)}\n\n'
            else:
                yield f'data: {json.dumps({"error": "Camera not active"})}\n\n'
            time.sleep(0.1)  # 10 Hz — faster than current 1 Hz
    resp = Response(stream_with_context(event_stream()), mimetype='text/event-stream')
    resp.headers['X-Accel-Buffering'] = 'no'
    resp.headers['Cache-Control'] = 'no-cache'
    return resp
```

**Phase 2 change is minimal:** `_session_id()` becomes `str(current_user.id)` and `@login_required` is added to both routes. No other change needed.

### Pattern 5: Service Modules (Zero Flask Imports Rule)

```python
# backend/app/services/auth_service.py
from ..repositories.user_repository import UserRepository
from ..models.user import User

class AuthService:
    def __init__(self, user_repo: UserRepository, bcrypt):
        self._repo = user_repo
        self._bcrypt = bcrypt

    def register(self, email: str, password: str) -> dict:
        if self._repo.find_by_email(email):
            raise ValueError('Email already registered')
        hashed = self._bcrypt.generate_password_hash(password).decode('utf-8')
        user = self._repo.create({'email': email, 'password': hashed})
        return {'user_id': user.id, 'email': user.email}

    def login(self, email: str, password: str) -> 'User | None':
        user_doc = self._repo.find_by_email_raw(email)
        if not user_doc:
            return None
        if not self._bcrypt.check_password_hash(user_doc['password'], password):
            return None
        return User(user_doc)

# Note: login_user() stays in blueprint — it requires Flask context.
# Service returns a User or None; blueprint calls login_user(user).
```

```python
# backend/app/repositories/user_repository.py
from bson.objectid import ObjectId
from ..models.user import User

class UserRepository:
    def __init__(self, collection):
        self._col = collection

    def find_by_email(self, email: str) -> 'User | None':
        doc = self._col.find_one({'email': email})
        return User(doc) if doc else None

    def find_by_email_raw(self, email: str) -> dict | None:
        return self._col.find_one({'email': email})

    def find_by_id(self, user_id: str) -> 'User | None':
        try:
            doc = self._col.find_one({'_id': ObjectId(user_id)})
            return User(doc) if doc else None
        except Exception:
            return None

    def create(self, data: dict) -> 'User':
        result = self._col.insert_one(data)
        data['_id'] = result.inserted_id
        return User(data)
```

### Anti-Patterns to Avoid

- **Anti-pattern: `global cam` / `global exercise` in routes.py.** Race condition under any multi-threaded or multi-worker server. Already documented in CONCERNS.md — this is the primary Phase 1 fix.
- **Anti-pattern: `Perciever()` in `Camera.__init__()`.** Triggers TF Hub download on every session start. Remove by injecting the already-loaded module.
- **Anti-pattern: abstract base classes in service layer.** `abc.ABC` is overengineering for a 3-service app. Zero ABCs — plain Python classes only.
- **Anti-pattern: Flask imports inside service modules.** `from flask import ...` inside `services/` breaks testability and violates the layer contract. Blueprint gets `current_app.camera_service`; service never touches `current_app`.
- **Anti-pattern: bcrypt instantiated twice.** Current `auth_routes.py` line 8 creates a second `bcrypt = Bcrypt()` at module scope alongside the app-bound `app.bcrypt`. Phase 1 deletes the module-level instance and uses the app-bound one via injection.
- **Anti-pattern: `load_dotenv()` commented out in create_app().** Line 13 of `__init__.py` is commented — fragile ordering. Uncomment it in Phase 1 with an explicit `dotenv_path` pointing to `backend/.env`.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Thread-safe queue between camera thread and HTTP thread | Custom ring buffer, list + lock | `queue.Queue(maxsize=N)` from Python stdlib | Queue.Full / Queue.Empty exceptions handle drop-oldest logic; stdlib is battle-tested |
| Input validation at API boundary | Manual `if not email or '@' not in email` | `pydantic.BaseModel` with `EmailStr` | Regex email validation has 60+ known edge cases; pydantic handles them |
| HTTP 422 error response for invalid input | Per-route `try/except ValidationError` | `@app.errorhandler(ValidationError)` global handler | One place, consistent response shape across all endpoints |
| Exercise-to-class routing | `if exercise == 'pushups': cls = Pushups` in routes | `EXERCISE_MAP` dict in `create_app()` | Dict lookup is O(1), DRY, and extensible |
| Camera device release on shutdown | Manual `atexit` in routes.py | `daemon=True` threads | Daemon threads die with the worker process automatically; no `atexit` needed |

**Key insight:** The service layer for a 3-endpoint auth + 2-endpoint workout + 3-endpoint camera app is ~200 lines of real code. Every abstraction added beyond plain Python classes and stdlib threading makes that number larger and the surface area for bugs wider.

---

## Runtime State Inventory

This is a refactor phase (rename `pushup_data_stream` → `exercise_data_stream` and restructure service layers). Checking all 5 runtime state categories:

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | MongoDB Atlas: `users` collection stores workouts as embedded map; no field names reference the endpoint paths or exercise globals | No data migration — field names in Mongo are unaffected by Flask restructuring |
| Live service config | None detected — no n8n, no external workflow engine, no service mesh | None |
| OS-registered state | No pm2, no Task Scheduler, no systemd unit files | None |
| Secrets/env vars | `backend/.env` has `SECRET_KEY` and `MONGO_URI`; neither key name is affected by this refactor | None — key names unchanged |
| Build artifacts | `backend/app/__pycache__/` partially tracked (per git status) — stale after restructure | Run `find backend -name '*.pyc' -delete && find backend -name '__pycache__' -delete` after restructure |

**SSE endpoint rename (REF-12):** The rename `/api/pushup_data_stream` → `/api/exercise_data_stream` is a code-and-config rename, not a data migration. All sites to update:
1. `backend/app/blueprints/camera.py` (new file — just name it correctly from the start)
2. `frontend/src/components/Data.tsx` line 25: `new EventSource("/api/pushup_data_stream")` → `new EventSource("/api/exercise_data_stream")`
3. Phase 3's `nginx.conf` SSE-specific location block (note this in Phase 3 research)

---

## Common Pitfalls

### Pitfall 1: Camera Thread Holds Lock During `thread.join()`
**What goes wrong:** If `stop_session()` is called while holding `self._lock` and then calls `worker.stop()` (which calls `_thread.join(timeout=3)`), and the camera thread tries to acquire the same lock to update its own state, deadlock.
**Why it happens:** Lock nesting when stop logic is inside the locked block.
**How to avoid:** Pop the worker from the dict inside the lock, then call `worker.stop()` outside the lock. The code example in Pattern 1 above does this correctly.
**Warning signs:** Server hangs when `/api/stop_camera` is called; gunicorn request times out after 3+ seconds.

### Pitfall 2: Perciever keypoints=None on First collect() Call
**What goes wrong:** The current `Perciever` has `self.keypoints = None` set only implicitly (no class-level declaration). After the refactor, if `exercise.process()` calls `verify()` before `detect()` has run, `collect()` raises `Exception('Must detect keypoints first.')`. Under the new `CameraWorker._run()` which calls `exercise.process(frame)` synchronously — and `process()` calls `detect()` first — this should not happen. But test the `verify()`-without-`detect()` path explicitly.
**How to avoid:** Add `self.keypoints = None` as an explicit class attribute in the refactored `Perciever.__init__()`. The existing code already has this implicitly; make it explicit.
**Warning signs:** `Exception: Must detect keypoints first.` in camera worker thread logs on first frame.

### Pitfall 3: `cam.latest_data` vs Queue Pattern Mismatch
**What goes wrong:** The current SSE route reads `cam.latest_data` (a simple dict attribute on the Camera iterator). The new design uses `data_queue`. If any code still references `cam.latest_data` after the refactor, it will either AttributeError or silently read stale data.
**How to avoid:** Delete `camera.py` (or rename it to `camera_legacy.py`) immediately after `CameraService` lands. There must be no code path to the old Camera class after the cutover.
**Warning signs:** Import errors from `from camera import Camera` after `camera.py` is deleted; or old SSE stream returning only error events.

### Pitfall 4: Blueprint Registration URL Prefix Change Breaks Existing Clients
**What goes wrong:** Current `__init__.py` registers `auth` blueprint with `url_prefix='/api/auth'`. The `main` blueprint has no prefix but all routes start with `/api/`. The new `camera_bp` and `workout_bp` need their routes to still match existing frontend fetch calls.
**How to avoid:** Keep the same URL prefixes. Register:
  - `auth_bp` with `url_prefix='/api/auth'` (same as now)
  - `camera_bp` with no prefix (routes start with `/api/`)
  - `workout_bp` with no prefix (routes start with `/api/`)
**Warning signs:** Frontend fetch calls return 404 after refactor; check blueprint registration in `create_app()`.

### Pitfall 5: exercise_data_stream Returns X-Accel-Buffering After Rename
**What goes wrong:** If the nginx `nginx.conf` SSE-specific location block still points to `/api/pushup_data_stream` (Phase 3 artifact), after the rename the general `/api/` block applies — which also has `proxy_buffering off`. This is actually fine for Phase 3, but the Phase 3 nginx config needs to be updated. Note this as a seam to verify.
**How to avoid:** The Phase 1 Flask SSE handler must set `X-Accel-Buffering: no` and `Cache-Control: no-cache` response headers (shown in Pattern 4 above) as belt-and-suspenders for any intermediate proxy.

### Pitfall 6: Double `perceiver.detect()` — The Exact Lines
**What goes wrong:** `pushups.py` `process()` calls `self.perceiver.detect(frame)` on line 29, then `update_reps()` (called from `process()` on line 41) calls `self.perceiver.detect(frame)` again on line 82.
**The fix:** Delete lines 81-82 of `pushups.py` (the `self.perceiver.detect(frame)` and `if not self.verify():` inside `update_reps()`). After `process()` runs `detect()`, `self.perceiver.keypoints` is populated. `update_reps()` can call `self.perceiver.collect()` directly because `detect()` already ran. The `verify()` call inside `update_reps()` (which itself calls `collect()`) will work because keypoints are fresh.
**Warning signs:** If reps are not counted after the fix — the issue is that `update_reps()` was relying on the second `detect()` to refresh keypoints between the `grade()` call and the `update_reps()` call. They run sequentially in the same frame so the keypoints are identical; removing the second detect is safe.

---

## Code Examples

### Bug Fix A: `workoutlogger.tsx` Search Filter (REF-11)
```typescript
// File: frontend/src/pages/workoutlogger/workoutlogger.tsx
// Line 166 — BEFORE:
{workouts.map((w) => (

// Line 166 — AFTER:
{filtered.map((w) => (
```
One word change. `filtered` is already computed on line 125 (already correct).

### Bug Fix B: `LogoutButton.tsx` Missing await (REF-09)
```typescript
// File: frontend/src/components/LogoutButton.tsx
// Line 12 — BEFORE:
const data = response.json();

// Line 12 — AFTER:
const data = await response.json();
```

### Bug Fix C: `/api/auth/profile` AttributeError (REF-08)
```python
# File: backend/app/auth_routes.py  (or future blueprints/auth.py)
# Line 95 — BEFORE:
'username': current_user.username,

# Line 95 — AFTER:
'username': getattr(current_user, 'username', None),
```
This mirrors the pattern already used in `check_auth` at line 128.

### Bug Fix D: Duplicate `/dashboard` Route (REF-10)
```typescript
// File: frontend/src/App.tsx
// Delete line 20 entirely:
<Route path="/dashboard" element={<Dashboard />} />   // ← DELETE THIS (second occurrence)
```
The first occurrence on line 16 stays.

### REF-12: Endpoint Rename in Data.tsx
```typescript
// File: frontend/src/components/Data.tsx
// Line 25 — BEFORE:
const eventSource = new EventSource("/api/pushup_data_stream");

// Line 25 — AFTER:
const eventSource = new EventSource("/api/exercise_data_stream");
```

### REF-07: Remove Double detect() in pushups.py
```python
# File: backend/pose_estimation/exercises/pushups.py
# Lines 81-84 — BEFORE:
def update_reps(self, frame):
    self.perceiver.detect(frame)   # ← DELETE THIS LINE
    if not self.verify():          # ← DELETE THIS LINE (verify() is already called in process())
        return
    h, w, _ = frame.shape

# AFTER:
def update_reps(self, frame):
    h, w, _ = frame.shape
```

**Note:** `self.side` is guaranteed to be set before `update_reps()` is called because `process()` calls `verify()` (which sets `self.side`) before calling `update_reps()`. The guard `if not self.verify(): return` inside `update_reps()` was only needed because the second `detect()` could fail; without it, the `self.side` check is sufficient. Verify this by confirming `process()` returns early if `self.side is None` (line 32-33 in current code — yes it does).

### load_dotenv fix in create_app()
```python
# File: backend/app/__init__.py
# Line 13 — BEFORE:
# load_dotenv()

# AFTER:
import os
from dotenv import load_dotenv
load_dotenv(os.path.join(os.path.dirname(__file__), '..', '.env'))
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| pydantic v1 `.parse_obj()` | pydantic v2 `.model_validate()` | pydantic 2.0 (2023) | Breaking rename; v2 is installed (2.11.7) — use `model_validate` |
| pydantic v1 `ValidationError.dict()` | pydantic v2 `.errors()` | pydantic 2.0 | Use `exc.errors(include_url=False)` to suppress pydantic.dev links |
| `threading.Thread(..., target=...)` + manual join | same (no change) | N/A | stdlib threading is still the correct tool for blocking C extensions |
| `hub.load()` each Camera() | `hub.load()` once in `create_app()` | This phase | Eliminates 10-30s cold start per session; enables preload_app for Phase 3 |

**Deprecated:**
- `camera.py` `Camera` class: replaced by `CameraWorker` + `CameraService`; delete after migration
- `auth_routes.py` `bcrypt = Bcrypt()` module-level instance (line 8): replaced by `current_app.bcrypt` via injection
- `routes.py` `global cam`, `global exercise` (lines 10-11): replaced by `app.camera_service`

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `email-validator` package name on PyPI is `email-validator` | Standard Stack | pydantic[email] would fail to install; verify with `pip index versions email-validator` |
| A2 | `session.get('_id')` returns a stable cookie-based identifier for anonymous users in Phase 1 | Pattern 4 | If it returns None on first request, `_session_id()` falls back to `'default'` — the fallback handles this |
| A3 | `EXERCISE_MAP` dict in `create_app()` referencing class objects (not instances) is safe to share across threads | Standard Stack / CameraService | Exercise classes are instantiated per `CameraWorker._run()` — each worker gets its own instance; the dict just holds class references which are immutable |

---

## Open Questions (RESOLVED)

All four questions below are handled procedurally inside plan actions (camera.py importer audit happens at execution time via grep), explicitly deferred to a later phase with a documented seam (login_view → Phase 2 SEC-07), or non-blocking (Evaluator.py disposal, AuthForm.tsx React import). No plan execution is blocked.

1. **`camera.py` deletion timing** — RESOLVED procedurally: Plan B Task 2 runs `grep -rn "from camera import\|^import camera" backend/` before deleting `camera.py` and halts if any importer other than `routes.py` remains.
   - What we know: `camera.py` contains the old `Camera` class that must be replaced by `CameraWorker`.
   - What's unclear: Does `run.py` or any other file import from `camera.py` besides `routes.py`?
   - Recommendation: `grep -rn "from camera import\|import camera" backend/` to find all callers before deleting. Expected: only `routes.py` — but verify.

2. **`Evaluator.py` disposal**
   - What we know: It runs `cv2.VideoCapture` at module scope and is tagged "DO NOT USE".
   - What's unclear: Is it in `.gitignore`? Does it appear in any test or CI step?
   - Recommendation: Delete it in the Phase 1 cleanup plan (along with stale `package-lock.json` files at root and `backend/`).

3. **Flask-Login `login_manager.login_view` for API blueprints**
   - What we know: `login_manager.login_view = 'auth.login'` currently redirects unauthenticated users to the login HTML page. For JSON API routes, a 401 JSON response is correct.
   - What's unclear: When SEC-07 adds `@login_required` to camera endpoints in Phase 2, will the redirect behavior cause issues?
   - Recommendation: In Phase 2, set `login_manager.request_loader` or set `login_manager.login_view = None` and configure `login_manager.unauthorized_callback` to return a JSON 401. Note this as a Phase 2 seam. Phase 1 leaves it unchanged.

4. **`AuthForm.tsx` uses `React.FC` without importing React at top-level**
   - What we know: `AuthForm.tsx` line 8 uses `React.FC<AuthFormProps>` but the import on line 1 imports `{ useState, ChangeEvent, FormEvent }` without `React` as default. In React 17+ (JSX transform), this is fine — `React.FC` is available as a type but does not need the runtime import. TypeScript compiles clean.
   - What's unclear: Is this consistent across all components?
   - Recommendation: Leave as-is — no bug. Noted here for planner awareness.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Python 3.10 | All backend | ✓ | 3.10.16 (Conda lahax env) | — |
| pydantic | REF-06 | ✓ | 2.11.7 | — |
| Flask | All backend | ✓ | 3.1.0 | — |
| tensorflow + tensorflow-hub | REF-03 | ✓ | 2.19.0 / 0.16.1 (Conda env) | — |
| opencv (cv2) | CameraWorker | ✓ | 4.10.0 (Conda env) | — |
| Node.js + npm | REF-13 TypeScript check | ✓ | (Vite dev available) | — |
| gunicorn | Phase 3 only | Not installed | — | Not needed in Phase 1; add to environment.yml now |
| email-validator | pydantic EmailStr | [ASSUMED] present | — | If absent: `pip install email-validator` |

**Missing dependencies with no fallback:** none for Phase 1.

**Missing dependencies with fallback:** `email-validator` — if `pydantic[email]` fails, use a simple regex validator in `RegisterRequest` as a temporary shim.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | None — no test framework installed or configured |
| Config file | None |
| Quick run command | Manual: `python run.py` + curl smoke tests |
| Full suite command | Manual only |

**Note from REQUIREMENTS.md Out of Scope:** "Adding new test framework / suite — Refactor must not regress functional behavior, but introducing pytest/vitest is deferred."

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| REF-01 | Camera state not in globals | manual-smoke | `curl localhost:5000/api/ping` while camera active | N/A |
| REF-02 | MJPEG stream delivers frames | manual-smoke | Open `/api/video_feed` in browser | N/A |
| REF-03 | MoveNet loads once (no re-download on stop/start) | manual-observation | Check console — no second `hub.load` print on restart | N/A |
| REF-04 | Each route handler < 15 lines | static-check | `wc -l` per handler after refactor | N/A |
| REF-05 | Service modules have no Flask imports | static-check | `grep -rn "from flask" backend/app/services/` returns empty | N/A |
| REF-06 | Empty body → 422 | manual-smoke | `curl -X POST localhost:5000/api/auth/register -d '{}'` returns 422 | N/A |
| REF-07 | One detect() per frame | manual-observation | CPU usage drops ~50% during pushup session | N/A |
| REF-08 | `/api/auth/profile` no AttributeError | manual-smoke | `curl` authenticated profile returns 200 | N/A |
| REF-09 | LogoutButton navigates after response | manual-smoke | Click logout; verify network tab shows response before redirect | N/A |
| REF-10 | No duplicate /dashboard route | static-check | `grep -n "dashboard" frontend/src/App.tsx` shows one Route | N/A |
| REF-11 | Search filter works | manual-smoke | Type in search box; list filters | N/A |
| REF-12 | Old endpoint 404s; new endpoint streams | manual-smoke | `curl localhost:5000/api/exercise_data_stream` returns SSE | N/A |
| REF-13 | `tsc --noEmit` passes | automated | `cd frontend && npx tsc --noEmit` | Already passes |

### Sampling Rate
- **Per task commit:** `cd frontend && npx tsc --noEmit` (catches REF-13 regressions; runs in ~3s)
- **Per plan merge:** Manual smoke test of MJPEG + SSE + auth + workout logger
- **Phase gate:** All 5 ROADMAP.md success criteria verified manually before moving to Phase 2

### Wave 0 Gaps
No test infrastructure exists and none is in scope per REQUIREMENTS.md. The `tsc --noEmit` command is the only automated check available. Manual smoke tests cover the rest.

---

## Security Domain

**Note:** Phase 1 is a structural refactor, not a security phase. SEC-* requirements are Phase 2. However, Phase 1 must not introduce new security regressions and must leave Phase 2 seams clean.

### Applicable ASVS Categories (Phase 1 scope only)

| ASVS Category | Applies to Phase 1 | Standard Control |
|---------------|-------------------|-----------------|
| V5 Input Validation | YES — REF-06 adds pydantic at blueprint boundary | `pydantic.BaseModel.model_validate()` + global ValidationError → 422 handler |
| V2 Authentication | NO — Flask-Login unchanged in Phase 1 | Phase 2 (SEC-02, SEC-03) |
| V3 Session Management | NO | Phase 2 |
| V4 Access Control | NO — `@login_required` on camera endpoints is Phase 2 (SEC-07) | Phase 2 |
| V6 Cryptography | NO — bcrypt wiring unchanged | Phase 2 |

### Phase 1 Security Seams (Not Fixes — Just "Don't Make Worse")

| Issue | Current State | Phase 1 Action | Phase 2 Fix |
|-------|--------------|----------------|-------------|
| `DEBUG=True` hardcoded | `config.py` line 9 | Leave unchanged — Phase 2 fixes it | SEC-04 |
| CORS wildcard | `__init__.py` line 45 | Leave unchanged | SEC-01 |
| Camera endpoints unauthenticated | No `@login_required` | Leave unchanged; `_session_id()` seam ready | SEC-07 |
| `SECRET_KEY=None` allowed | `config.py` no assertion | Leave unchanged | SEC-03 |
| ValidationError → 500 (current) | No handler | **FIX in Phase 1 (REF-06)** | Already done |

---

## Suggested Plan Slicing (for Planner)

Given `granularity: coarse` in config and the shape of the work, three plans are recommended:

**Plan A — Four Bug Fixes + TS Cleanup** (lowest risk, no service layer change)
- REF-07: Delete redundant `perceiver.detect()` in `pushups.py`
- REF-08: Fix `current_user.username` AttributeError in `auth_routes.py`
- REF-09: Add `await` in `LogoutButton.tsx`
- REF-10: Remove duplicate `/dashboard` route in `App.tsx`
- REF-11: Fix `workouts.map` → `filtered.map` in `workoutlogger.tsx`
- Cleanup: Remove `initialWorkouts` dead code constant; delete stale `package-lock.json` files at root and backend
- Verify: `cd frontend && npx tsc --noEmit` passes; manual smoke test

**Plan B — CameraService + MoveNet Load-Once + SSE Rename** (structural camera refactor)
- Create `backend/app/services/camera_service.py` with `CameraService` + `CameraWorker`
- Refactor `Perciever.__init__()` to accept `model_module` parameter
- Add model load + `app.camera_service` + `app.perceiver` + `app.exercise_map` to `create_app()`
- Create `backend/app/blueprints/camera.py` (new `camera_bp` replacing camera routes from `routes.py`)
- REF-12: Rename endpoint to `/api/exercise_data_stream`; update `Data.tsx`
- Delete `camera.py` (old Camera class — logic moved to CameraWorker)
- Remove camera routes from `routes.py` (or delete `routes.py` entirely at end of plan)
- Verify: MJPEG stream visible; SSE stream delivers data; no black screen

**Plan C — Service Layer + Repositories + Schemas + 422 Handler** (auth + workout extraction)
- Create `backend/app/blueprints/auth.py`, `workout.py`
- Create `backend/app/services/auth_service.py`, `workout_service.py`, `pose_service.py`
- Create `backend/app/repositories/user_repository.py`, `workout_repository.py`
- Create `backend/app/schemas/auth.py`, `workout.py`, `camera.py`
- Move `user_model.py` → `models/user.py`
- Register `@app.errorhandler(ValidationError)` → 422 in `create_app()`
- Fix standalone `bcrypt = Bcrypt()` in `auth_routes.py` — delete it, use app-bound instance
- Fix `load_dotenv()` commenting in `create_app()`
- Delete `auth_routes.py` and `routes.py` (replaced by blueprints/)
- Verify: All ROADMAP success criteria pass

**Ordering:** A → B → C. Plan A can be a single git commit. Plan B is the riskiest (camera break) and should be tested with the dev server (`python run.py`) before committing. Plan C is the most file-churn but lowest runtime risk (logic move, not logic change).

---

## Sources

### Primary (HIGH confidence)
- Direct read of `backend/app/routes.py` — global cam/exercise, gen_frames, SSE, send_string [VERIFIED: codebase]
- Direct read of `backend/app/auth_routes.py` — duplicate bcrypt, username AttributeError [VERIFIED: codebase]
- Direct read of `backend/pose_estimation/exercises/pushups.py` — double detect lines 29, 82 [VERIFIED: codebase]
- Direct read of `backend/pose_estimation/Perceiver.py` — hub.load in __init__ [VERIFIED: codebase]
- Direct read of `backend/camera.py` — Camera iterator, latest_data attribute [VERIFIED: codebase]
- Direct read of `backend/app/__init__.py` — create_app structure, bcrypt/login_manager setup [VERIFIED: codebase]
- Direct read of `frontend/src/components/Data.tsx` — EventSource URL [VERIFIED: codebase]
- Direct read of `frontend/src/components/LogoutButton.tsx` — missing await [VERIFIED: codebase]
- Direct read of `frontend/src/pages/workoutlogger/workoutlogger.tsx` — workouts.map bug [VERIFIED: codebase]
- Direct read of `frontend/src/App.tsx` — duplicate /dashboard route [VERIFIED: codebase]
- Direct read of `frontend/tsconfig.app.json` — `"strict": true` confirmed [VERIFIED: codebase]
- `tsc --noEmit` run result — zero errors [VERIFIED: bash execution]
- `pip show pydantic` — version 2.11.7 installed [VERIFIED: bash execution]
- `.planning/research/ARCHITECTURE.md` — CameraService pattern, MoveNet load-once, service layer structure [CITED]
- `.planning/research/PITFALLS.md` — ValidationError → 500, double detect, global cam race [CITED]
- `.planning/research/SUMMARY.md` — gthread vs gevent resolution, gunicorn.conf.py spec [CITED]
- `.planning/codebase/CONCERNS.md` — all 5 named bugs with exact line numbers [CITED]

### Secondary (MEDIUM confidence)
- `.planning/research/SUMMARY.md` — pydantic 2.11.7 version noted (matches pip show result)
- `.planning/codebase/ARCHITECTURE.md` — component responsibilities, current data flow

### Tertiary (LOW confidence)
- `email-validator` package name on PyPI [ASSUMED] — verify before adding to environment.yml

---

## Metadata

**Confidence breakdown:**
- Bug fix locations: HIGH — exact line numbers confirmed by direct code read
- CameraService pattern: HIGH — from ARCHITECTURE.md which was verified via Context7
- pydantic integration: HIGH — pydantic 2.11.7 confirmed installed; pattern from PITFALLS.md
- TypeScript status: HIGH — tsc --noEmit ran clean; strict:true confirmed in tsconfig.app.json
- Service layer file structure: HIGH — matches ARCHITECTURE.md target structure
- Phase 1 vs Phase 2 seam (session_id): MEDIUM — `'default'` interim strategy is pragmatic for single-user dev; Phase 2 change path is clear

**Research date:** 2026-05-19
**Valid until:** 2026-06-18 (30 days — stable stack, no fast-moving dependencies in Phase 1 scope)
