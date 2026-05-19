---
phase: 01-backend-refactor
plan: B
type: execute
wave: 2
depends_on:
  - 01-A
files_modified:
  - backend/app/__init__.py
  - backend/app/services/__init__.py
  - backend/app/services/camera_service.py
  - backend/app/blueprints/__init__.py
  - backend/app/blueprints/camera.py
  - backend/app/routes.py
  - backend/pose_estimation/Perceiver.py
  - backend/camera.py
  - backend/app/config_keys.py
  - frontend/src/components/Data.tsx
  - backend/tests/test_camera_service.py
  - backend/tests/test_camera_blueprint.py
  - backend/tests/test_perceiver.py
autonomous: true
requirements:
  - REF-01
  - REF-02
  - REF-03
  - REF-12
must_haves:
  truths:
    - "No `global cam` or `global exercise` statement exists anywhere in backend/app/"
    - "MoveNet (tensorflow_hub.load) is called exactly once during application startup — not in Perciever.__init__, not in Camera.__init__, not per request"
    - "The CameraService owns a session_id → CameraWorker registry protected by a threading.Lock"
    - "Each CameraWorker runs in a daemon=True background thread and pushes JPEG frames into a bounded queue.Queue(maxsize=2) and exercise data into queue.Queue(maxsize=10)"
    - "The blueprint generators (/api/video_feed, /api/exercise_data_stream) only read from the queues — they never call cv2 directly and never touch the Perceiver"
    - "The endpoint `/api/pushup_data_stream` no longer exists; `/api/exercise_data_stream` returns text/event-stream"
    - "The frontend EventSource in Data.tsx targets `/api/exercise_data_stream` (lockstep with the backend rename)"
    - "config.Config exposes `MOVENET_MODEL_PATH` (default = TF Hub URL) so Phase 3 can override to a local path without touching code"
  artifacts:
    - path: "backend/app/services/camera_service.py"
      provides: "CameraService + CameraWorker classes; daemon thread + bounded queues"
      contains: "class CameraService"
      min_lines: 80
    - path: "backend/app/blueprints/camera.py"
      provides: "camera_bp Blueprint with /api/video_feed, /api/stop_camera, /api/send_string, /api/exercise_data_stream"
      contains: "exercise_data_stream"
    - path: "backend/app/__init__.py"
      provides: "create_app() loads MoveNet once, builds Perciever, instantiates CameraService, attaches to app"
      contains: "app.camera_service"
    - path: "backend/pose_estimation/Perceiver.py"
      provides: "Perciever class no longer calls hub.load in __init__"
      contains: "def __init__(self, model_module"
    - path: "backend/app/config_keys.py"
      provides: "Single source of truth for MOVENET_MODEL_PATH default (TF Hub URL)"
      contains: "MOVENET_MODEL_PATH"
  key_links:
    - from: "backend/app/__init__.py::create_app"
      to: "tensorflow_hub.load"
      via: "called exactly once with MOVENET_MODEL_PATH config value"
      pattern: "hub\\.load\\("
    - from: "backend/app/services/camera_service.py::CameraWorker"
      to: "threading.Thread"
      via: "daemon=True; reads cv2.VideoCapture; pushes JPEG + data into bounded queues"
      pattern: "daemon=True"
    - from: "backend/app/blueprints/camera.py::video_feed"
      to: "current_app.camera_service.get_frame"
      via: "generator polls frame_queue; no cv2 import, no Perciever import"
      pattern: "camera_service\\.get_frame"
    - from: "backend/app/blueprints/camera.py::exercise_data_stream"
      to: "current_app.camera_service.get_latest_data"
      via: "SSE; route path is /api/exercise_data_stream (REF-12)"
      pattern: "/api/exercise_data_stream"
    - from: "frontend/src/components/Data.tsx"
      to: "/api/exercise_data_stream"
      via: "new EventSource(\"/api/exercise_data_stream\")"
      pattern: "/api/exercise_data_stream"
---

<objective>
Replace the module-global `cam` / `exercise` state in `routes.py` with a `CameraService` registry attached to the Flask app, move MoveNet model loading to `create_app()` (load once, share via constructor injection), and rename the SSE endpoint to its exercise-agnostic path. This plan is the single biggest structural change in Phase 1 — everything Plan C does sits on top of it.

Purpose: The camera-global-state bug silently produces a black MJPEG feed under any multi-worker server (gunicorn in Phase 3) and serializes camera state across all users. The MoveNet re-instantiation pattern triggers a 10-30s TF Hub download every time a session starts. Both must die before Phase 3 introduces gunicorn or Plan C splits auth/workout into clean blueprints.

Output: A new `services/camera_service.py` (CameraService + CameraWorker), a new `blueprints/camera.py`, a Perciever refactor that accepts an injected model module, a `create_app()` that loads MoveNet once and instantiates the service, the deletion of `routes.py`'s camera/SSE handlers (mongo handlers stay until Plan C moves them), the deletion of the old `camera.py` Camera class, and the lockstep frontend rename of the SSE URL. The session_id source is hardcoded to the literal string `'default'` — that string is the seam Phase 2 (SEC-07) replaces with `str(current_user.id)`.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/ROADMAP.md
@.planning/STATE.md
@.planning/REQUIREMENTS.md
@.planning/research/SUMMARY.md
@.planning/research/ARCHITECTURE.md
@.planning/research/PITFALLS.md
@.planning/codebase/CONCERNS.md
@.planning/phases/01-backend-refactor/01-RESEARCH.md
@.planning/phases/01-backend-refactor/01-VALIDATION.md
@.planning/phases/01-backend-refactor/01-A-SUMMARY.md

<interfaces>
<!-- Source patterns + contract definitions the executor needs. -->

Current routes.py state (to be removed/migrated in this plan):
  - Lines 10-11: `exercise = 'pushups'` / `cam = None` (module globals — DELETE)
  - Lines 17-27: gen_frames() reads from `cam` iterator (REMOVE — replace with queue-based generator in blueprint)
  - Lines 29-37: video_feed route (MOVE to blueprints/camera.py, queue-based)
  - Lines 39-47: stop_camera route (MOVE to blueprints/camera.py — calls service.stop_session)
  - Lines 89-101: pushup_data_stream route (MOVE to blueprints/camera.py, RENAME to exercise_data_stream)
  - Lines 103-122: send_string route (MOVE to blueprints/camera.py — calls service.start_session)
  - Lines 49-87: mongowrite / mongoget — KEEP IN ROUTES.PY for now (Plan C splits these into workout blueprint)

Current Perciever (backend/pose_estimation/Perceiver.py):
  - Line 7-8: `def __init__(self): self.model = hub.load("https://tfhub.dev/...")`
  - Line 16: `marked = self.model.signatures['serving_default'](tf.constant(arr))`
  Refactor target — accept loaded module as constructor argument:
    def __init__(self, model_module):
        self.model = model_module
        self.input_size = 192
        self.keypoints = None   # NEW — explicit declaration (Pitfall 2 in RESEARCH.md)
  Class name stays `Perciever` (misspelled — keep, see CONCERNS.md "Perciever Class Name Is a Persistent Typo"; rename is deferred).

Current Camera (backend/camera.py): the entire file is replaced. Its logic moves into CameraWorker._run() in the new camera_service.py. DELETE backend/camera.py after Task 2 lands and grep confirms no remaining imports of `from camera import Camera`.

create_app() additions (backend/app/__init__.py):
  - Uncomment `load_dotenv()` and pass explicit dotenv_path (CONCERNS.md "load_dotenv() Disabled" — fix in this plan as a Plan B side-effect since we are already editing create_app)
  - Import `tensorflow_hub as hub` at top of file
  - After `app.config.from_object('config.Config')`:
      model_path = app.config.get('MOVENET_MODEL_PATH',
          'https://tfhub.dev/google/movenet/singlepose/lightning/4')
      movenet_module = hub.load(model_path)
      from pose_estimation.Perceiver import Perciever
      app.perceiver = Perciever(movenet_module)
      from pose_estimation.exercises.pushups import Pushups
      from pose_estimation.exercises.legraise import LegRaise
      from pose_estimation.exercises.shoulderpress import ShoulderPress
      app.exercise_map = {
          'pushups': Pushups,
          'legraise': LegRaise,
          'shoulderpress': ShoulderPress,
      }
      from .services.camera_service import CameraService
      app.camera_service = CameraService()
  - Register the new camera blueprint: `from .blueprints.camera import camera_bp; app.register_blueprint(camera_bp)` (no url_prefix — routes already start with /api/)
  - Keep `app.register_blueprint(main)` (still hosts /api/mongoget, /api/mongowrite, /api/ping until Plan C)

CameraService contract (services/camera_service.py — full pattern in RESEARCH.md Pattern 1, reproduced here for the executor):
  class CameraWorker:
      session_id: str
      exercise_name: str
      frame_queue: queue.Queue(maxsize=2)
      data_queue: queue.Queue(maxsize=10)
      _stop_event: threading.Event
      _thread: threading.Thread (daemon=True)
      start(perceiver, exercise_cls) → spawns thread running _run
      _run(perceiver, exercise_cls):
          cap = cv2.VideoCapture(0); exercise = exercise_cls(perceiver)
          loop until _stop_event.is_set():
              ret, frame = cap.read(); if not ret: break
              frame = cv2.flip(frame, 1)
              result = exercise.process(frame)
              _, jpeg = cv2.imencode('.jpg', frame); jpeg_bytes = jpeg.tobytes()
              put jpeg_bytes into frame_queue with drop-oldest-on-full semantics (RESEARCH.md Pattern 1)
              put result into data_queue with drop-on-full semantics
          finally: cap.release()
      stop() → set _stop_event, _thread.join(timeout=3)

  class CameraService:
      _workers: dict[str, CameraWorker]
      _lock: threading.Lock
      start_session(session_id, exercise_name, perceiver, exercise_map)
          → pop existing worker inside lock, stop it OUTSIDE the lock (Pitfall 1), create new worker, register
      get_frame(session_id) → returns next JPEG bytes from frame_queue (0.1s timeout) or None
      get_latest_data(session_id) → drains data_queue, returns last item or None
      stop_session(session_id) → pop+stop with same lock discipline

camera_bp contract (blueprints/camera.py):
  Blueprint('camera', __name__) — NO url_prefix (routes are absolute /api/...)
  Helper: def _session_id() -> str: return 'default'   # Phase 2 SEC-07 swaps this to str(current_user.id)

  @camera_bp.get('/api/video_feed') → Response(generator, mimetype='multipart/x-mixed-replace; boundary=frame')
      generator yields b'--frame\r\nContent-Type: image/jpeg\r\n\r\n' + jpeg + b'\r\n' for each frame from service.get_frame
      If service.get_frame returns None, `continue` (do not yield empty frames)

  @camera_bp.get('/api/stop_camera') → calls service.stop_session(_session_id()); returns {'message': 'Camera stopped'}, 200

  @camera_bp.post('/api/send_string') → reads request.get_json(), expects {'message': '<exercise>'}; validates against current_app.exercise_map keys; calls service.start_session(_session_id(), msg, current_app.perceiver, current_app.exercise_map); returns 200. (Plan C replaces the manual validation with a pydantic schema; for now keep the existing list-membership check matching current behavior.)

  @camera_bp.get('/api/exercise_data_stream') → SSE
      mimetype='text/event-stream'
      Response headers: X-Accel-Buffering: no, Cache-Control: no-cache
      generator: while True: data = service.get_latest_data(_session_id()); if data is not None: yield f"data: {json.dumps(data)}\n\n"; else yield error event; time.sleep(0.1)  (NOTE: 10 Hz, faster than current 1 Hz — RESEARCH.md Pattern 4)

config.Config addition (backend/config.py):
  MOVENET_MODEL_PATH = os.getenv('MOVENET_MODEL_PATH', 'https://tfhub.dev/google/movenet/singlepose/lightning/4')
  DEBUG remains True (do NOT change DEBUG handling in this plan — that is SEC-04 in Phase 2).
  SECRET_KEY and MONGO_URI handling unchanged.

backend/app/config_keys.py — new module exporting `MOVENET_MODEL_DEFAULT = 'https://tfhub.dev/google/movenet/singlepose/lightning/4'` as a single source of truth. config.py imports this so Phase 3's Docker bake step has one constant to monkeypatch / override via env.

frontend/src/components/Data.tsx line 25:
  Before: const eventSource = new EventSource("/api/pushup_data_stream");
  After:  const eventSource = new EventSource("/api/exercise_data_stream");

Phase 2 seams left intentionally untouched:
  - CORS wildcard (SEC-01)
  - SameSite/HttpOnly/Secure cookie flags (SEC-02)
  - SECRET_KEY assertion (SEC-03)
  - DEBUG env-driven (SEC-04)
  - @login_required on camera blueprint routes (SEC-07) — the `_session_id()` helper IS the seam
  - Auth0 removal (SEC-06)
</interfaces>
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Build CameraService + CameraWorker + refactor Perciever to accept injected model</name>
  <files>backend/app/services/__init__.py, backend/app/services/camera_service.py, backend/pose_estimation/Perceiver.py, backend/app/config_keys.py, backend/config.py, backend/tests/test_camera_service.py, backend/tests/test_perceiver.py</files>
  <read_first>
    - .planning/phases/01-backend-refactor/01-RESEARCH.md (Pattern 1 — CameraService Singleton + CameraWorker; Pattern 2 — MoveNet Load-Once)
    - .planning/research/PITFALLS.md (Pitfall 1 — lock+join deadlock; Pitfall 2 — keypoints=None on first collect)
    - backend/camera.py (the source of the logic CameraWorker replaces — read end-to-end before writing CameraWorker._run)
    - backend/pose_estimation/Perceiver.py (current state — 35 lines; the refactor is small)
    - backend/pose_estimation/exercises/Exercise.py (the abstract base — confirms exercise.process(frame) is the loop's contract)
    - backend/pose_estimation/exercises/pushups.py (post-Plan-A — confirms Pushups(perceiver) constructor signature)
    - backend/config.py (current Config class — add MOVENET_MODEL_PATH without changing DEBUG or SECRET_KEY behavior)
    - backend/tests/conftest.py (Plan A's stub_movenet fixture — the test for Perciever depends on it)
  </read_first>
  <behavior>
    - Perciever() instantiated without arguments raises TypeError (the model_module argument is mandatory). Perciever(stub_module) constructs successfully and `detect(frame)` populates self.keypoints.
    - CameraService().start_session('s1', 'pushups', perceiver, exercise_map) returns within 100 ms (spawning the worker thread does not block). The worker thread is `daemon=True` and `is_alive() == True` after start.
    - CameraService().get_frame('s1') returns bytes within ~250 ms once a worker is running (or None if no worker). Returns None for unknown session_id.
    - CameraService().get_latest_data('s1') returns the most recent dict put on the data queue (drains stale entries).
    - CameraService().stop_session('s1') joins the worker thread within 3 seconds; subsequent get_frame returns None.
    - Calling start_session twice with the same session_id replaces the worker — old worker is stopped, new one is alive. No deadlock (Pitfall 1).
    - backend/app/config_keys.py exports a `MOVENET_MODEL_DEFAULT` constant. backend/config.py reads MOVENET_MODEL_PATH from env, defaulting to that constant.
  </behavior>
  <action>
    Create `backend/app/services/__init__.py` (empty file — establishes the package). Create `backend/app/config_keys.py` exporting `MOVENET_MODEL_DEFAULT = "https://tfhub.dev/google/movenet/singlepose/lightning/4"` as a module-level constant. Edit `backend/config.py` to add `MOVENET_MODEL_PATH = os.getenv('MOVENET_MODEL_PATH', MOVENET_MODEL_DEFAULT)` after importing `from .app.config_keys import MOVENET_MODEL_DEFAULT` — be careful: backend/config.py sits at the backend root and `app.config_keys` is the importable path; verify by reading run.py's PYTHONPATH expectation (it runs from `backend/`). If import circularity surfaces, define MOVENET_MODEL_DEFAULT directly in config.py and have config_keys.py re-export from there.

    Refactor `backend/pose_estimation/Perceiver.py`: change `def __init__(self):` to `def __init__(self, model_module):` per RESEARCH.md Pattern 2; assign `self.model = model_module`; remove the `import tensorflow_hub as hub` line; remove the `hub.load(...)` call; add `self.keypoints = None` as an explicit attribute (Pitfall 2 mitigation). Keep the misspelled class name `Perciever` (CONCERNS.md flags it but defers the rename). Do not change detect() or collect() bodies. Delete the `if __name__ == '__main__':` demo block at the bottom (it was a dev-only smoke test calling `Perciever()` with no args — that signature no longer exists; leaving it would break import-time discovery).

    Create `backend/app/services/camera_service.py` implementing the two classes per RESEARCH.md Pattern 1. Use `import queue, threading, cv2, json` (no Flask imports — services must be Flask-free per REF-04). The full pattern is in RESEARCH.md lines 204-312; reproduce that structure verbatim with two adjustments: (1) inside _run, the import order matters — `import cv2` must NOT happen at module top-level if it interferes with thread startup; per the codebase camera.py already imports cv2 at module level so module-level import is fine. (2) Honor Pitfall 1: pop worker from `_workers` inside the lock, call `.stop()` OUTSIDE the lock.

    Write `backend/tests/test_perceiver.py`: import Perciever; instantiating with no args raises TypeError; passing the stub_movenet fixture's fake module constructs successfully; `p.keypoints is None` immediately after construction; after `p.detect(np.zeros((480,640,3), dtype=np.uint8))`, `p.keypoints` is a numpy array.

    Write `backend/tests/test_camera_service.py`: do NOT exercise cv2.VideoCapture(0) — that requires real hardware and is a manual smoke test. Instead, unit-test the service's pure dict/lock semantics by injecting a fake CameraWorker class via monkeypatch: monkeypatch `app.services.camera_service.CameraWorker` to a Mock that records start/stop calls. Then assert: start_session creates an entry in _workers; double start replaces; stop_session removes; get_frame on unknown session returns None; get_frame delegates to the mocked worker's frame_queue.get. The real CameraWorker._run + cv2 loop is exercised manually (see <verification> at plan level).
  </action>
  <verify>
    <automated>cd backend && python -m pytest tests/test_perceiver.py tests/test_camera_service.py -x -q && grep -q "class CameraService" app/services/camera_service.py && grep -q "daemon=True" app/services/camera_service.py && grep -q "def __init__(self, model_module" pose_estimation/Perceiver.py && [ "$(grep -c 'from flask' app/services/camera_service.py)" = "0" ]</automated>
  </verify>
  <acceptance_criteria>
    - File exists: `backend/app/services/camera_service.py` contains the literal `class CameraService` AND `class CameraWorker` AND `daemon=True` AND `queue.Queue(maxsize=2)` AND `queue.Queue(maxsize=10)`
    - `grep -c "from flask" backend/app/services/camera_service.py` returns 0 (service layer must not import Flask — REF-04 constraint)
    - File exists: `backend/app/config_keys.py` contains the literal `MOVENET_MODEL_DEFAULT`
    - `grep -c "MOVENET_MODEL_PATH" backend/config.py` returns at least 1
    - `grep -c "hub.load" backend/pose_estimation/Perceiver.py` returns 0 (Perciever no longer downloads the model)
    - `grep -q "def __init__(self, model_module" backend/pose_estimation/Perceiver.py` succeeds
    - `grep -q "self.keypoints = None" backend/pose_estimation/Perceiver.py` succeeds (Pitfall 2 explicit declaration)
    - Command: `cd backend && python -m pytest tests/test_perceiver.py tests/test_camera_service.py -x -q` exits 0
  </acceptance_criteria>
  <done>CameraService + CameraWorker exist with correct lock discipline, daemon threads, and bounded queues. Perciever accepts an injected model module and no longer touches TF Hub. Both are unit-tested. No Flask imports leaked into the service layer.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Wire create_app() to load MoveNet once + create camera blueprint + rename SSE endpoint atomically with frontend</name>
  <files>backend/app/__init__.py, backend/app/blueprints/__init__.py, backend/app/blueprints/camera.py, backend/app/routes.py, backend/camera.py, frontend/src/components/Data.tsx, backend/tests/test_camera_blueprint.py</files>
  <read_first>
    - backend/app/__init__.py (current create_app — 55 lines; the file to augment)
    - backend/app/routes.py (post-Plan-A — must remove camera/SSE/send_string/stop_camera routes from here; keep mongowrite/mongoget/ping)
    - backend/camera.py (delete after Task 1's CameraWorker absorbs its logic — re-confirm no other imports of `from camera import Camera`)
    - frontend/src/components/Data.tsx (line 25 — the EventSource URL string)
    - .planning/phases/01-backend-refactor/01-RESEARCH.md (Pattern 4 — Session ID Source; Pitfall 3 — `cam.latest_data` vs queue mismatch; Pitfall 4 — blueprint URL prefix)
    - .planning/research/PITFALLS.md (Pitfall 9 / Pattern 3 — SSE response headers X-Accel-Buffering, Cache-Control)
    - backend/tests/conftest.py (the stub_movenet fixture must remain effective — create_app's new hub.load must respect the monkeypatch)
  </read_first>
  <behavior>
    - `create_app()` calls `tensorflow_hub.load(MOVENET_MODEL_PATH)` exactly once. In tests, the monkeypatched stub returns the fake module. In dev, the network call happens once at boot.
    - `app.perceiver`, `app.exercise_map`, `app.camera_service` are all set after create_app returns. None of these triggers a second hub.load.
    - GET /api/video_feed returns Content-Type: multipart/x-mixed-replace; boundary=frame and streams (in dev, with a real webcam, JPEG frames; in tests with no camera, the generator never yields — that is acceptable for the unit test which uses the test client to check the Content-Type header and routing wiring only).
    - POST /api/send_string with `{"message": "pushups"}` returns 200 and triggers `camera_service.start_session('default', 'pushups', app.perceiver, app.exercise_map)`. The invalid case `{"message": "yoga"}` returns 400.
    - GET /api/exercise_data_stream returns Content-Type: text/event-stream, with response headers `X-Accel-Buffering: no` and `Cache-Control: no-cache`. GET /api/pushup_data_stream returns 404 (the old endpoint is gone).
    - GET /api/stop_camera calls `camera_service.stop_session('default')` and returns 200.
    - Frontend Data.tsx connects to `/api/exercise_data_stream`. There is no remaining occurrence of `pushup_data_stream` anywhere under `frontend/src/`.
    - `backend/camera.py` no longer exists; `grep -rn "from camera import" backend/` and `grep -rn "import camera" backend/` return zero matches (excluding tests directory if any references existed there — which they should not).
    - `routes.py` no longer contains `global cam`, `global exercise`, `Camera`, `gen_frames`, `video_feed`, `stop_camera`, `pushup_data_stream`, or `send_string`. It retains only `/api/ping`, `/api/mongowrite`, `/api/mongoget`.
  </behavior>
  <action>
    Edit `backend/app/__init__.py`: uncomment the `load_dotenv()` call on line 13 and pass an explicit dotenv_path: `from dotenv import load_dotenv; load_dotenv(os.path.join(os.path.dirname(__file__), '..', '.env'))` near the top of create_app() (CONCERNS.md "load_dotenv() Disabled" — fix it here while we're already editing the file). Add `import tensorflow_hub as hub` at the top of the file. After `app.config.from_object('config.Config')`, insert the model-load block from the <interfaces> section: read MOVENET_MODEL_PATH from config, call hub.load once, instantiate `Perciever(movenet_module)`, build `app.exercise_map` from the three Exercise classes, instantiate `CameraService` and attach as `app.camera_service`. Import the new `camera_bp` from `.blueprints.camera` and register it with `app.register_blueprint(camera_bp)` (no url_prefix). Keep the existing `main` blueprint registration — it still hosts mongo + ping. Keep the existing `auth` blueprint registration. Do NOT touch CORS, cookie flags, or DEBUG — those are Phase 2.

    Create `backend/app/blueprints/__init__.py` (empty file). Create `backend/app/blueprints/camera.py` per the camera_bp contract in <interfaces>: four routes — `/api/video_feed` (MJPEG), `/api/stop_camera`, `/api/send_string`, `/api/exercise_data_stream` (SSE). Implement the `_session_id()` helper returning the literal `'default'`. Use `stream_with_context` for the SSE generator. Set the SSE response headers explicitly: `resp.headers['X-Accel-Buffering'] = 'no'` and `resp.headers['Cache-Control'] = 'no-cache'`. The send_string route validates that `message` is in `current_app.exercise_map.keys()` (this is interim — Plan C replaces with pydantic). Each handler must be under 15 lines of code (REF-04 budget).

    Edit `backend/app/routes.py`: delete the `exercise = 'pushups'`, `cam = None` module globals; delete `gen_frames`, the `/api/video_feed`, `/api/stop_camera`, `/api/pushup_data_stream`, `/api/send_string` route handlers entirely; delete the `from camera import Camera` and the `import cv2`, `import time`, `import json` imports (unless still used elsewhere — verify before deleting). Keep `/api/ping`, `/api/mongowrite`, `/api/mongoget` (these move in Plan C). The resulting `routes.py` should be ~50 lines.

    Delete `backend/camera.py` outright. Before deletion, run `grep -rn "from camera import\|^import camera" backend/` and confirm zero remaining importers — if any exist, halt and report.

    Edit `frontend/src/components/Data.tsx` line 25: change `"/api/pushup_data_stream"` to `"/api/exercise_data_stream"`. This is the only frontend caller (RESEARCH.md confirmed via grep).

    Write `backend/tests/test_camera_blueprint.py` using the `client` fixture from conftest. Tests: (a) GET /api/exercise_data_stream returns response.headers['Content-Type'] starting with 'text/event-stream'; (b) GET /api/pushup_data_stream returns 404; (c) POST /api/send_string with `{"message":"yoga"}` returns 400; (d) POST /api/send_string with `{"message":"pushups"}` returns 200 — monkeypatch `current_app.camera_service.start_session` to a Mock so no real camera is touched; (e) the test client app has `app.perceiver` and `app.camera_service` attributes set (proves create_app wired them).
  </action>
  <verify>
    <automated>cd backend && python -m pytest tests/test_camera_blueprint.py -x -q && [ "$(grep -c 'global cam\|global exercise' app/routes.py)" = "0" ] && [ "$(grep -rc 'pushup_data_stream' app/ blueprints/ 2>/dev/null | grep -v ':0$' | wc -l | tr -d ' ')" = "0" ] && [ "$(grep -rc 'pushup_data_stream' ../frontend/src/ 2>/dev/null | grep -v ':0$' | wc -l | tr -d ' ')" = "0" ] && grep -q "/api/exercise_data_stream" app/blueprints/camera.py && grep -q "/api/exercise_data_stream" ../frontend/src/components/Data.tsx && [ ! -f camera.py ] && grep -q "app.camera_service = CameraService" app/__init__.py && grep -q "hub.load" app/__init__.py && cd ../frontend && npx tsc --noEmit</automated>
  </verify>
  <acceptance_criteria>
    - File does NOT exist: `backend/camera.py`
    - `grep -c "global cam" backend/app/routes.py` returns 0
    - `grep -c "global exercise" backend/app/routes.py` returns 0
    - `grep -c "from camera import" backend/app/` (across files) returns 0
    - `grep -rc "pushup_data_stream" backend/app/` returns 0 (excluding lines that are comments — none should exist)
    - `grep -rc "pushup_data_stream" frontend/src/` returns 0
    - `grep -c "/api/exercise_data_stream" backend/app/blueprints/camera.py` returns at least 1
    - `grep -c "/api/exercise_data_stream" frontend/src/components/Data.tsx` returns exactly 1
    - `grep -c "app.camera_service = CameraService" backend/app/__init__.py` returns at least 1
    - `grep -c "app.perceiver = Perciever" backend/app/__init__.py` returns at least 1
    - `grep -c "hub.load" backend/app/__init__.py` returns at least 1
    - `grep -c "hub.load" backend/pose_estimation/Perceiver.py` returns 0 (sanity — model load happens ONLY in create_app)
    - `grep -c "load_dotenv" backend/app/__init__.py` returns at least 1 (the call must be uncommented and invoked)
    - Command: `cd backend && python -m pytest tests/test_camera_blueprint.py -x -q` exits 0
    - Command: `cd frontend && npx tsc --noEmit` exits 0
    - Manual smoke (developer): start `python backend/run.py`; observe ONE "Loading MoveNet" / hub.load log line at boot, none on subsequent requests; visit dashboard, select pushups; MJPEG feed at /api/video_feed shows live frames; SSE at /api/exercise_data_stream emits JSON every ~100ms; stop_camera releases the device cleanly (no hang).
  </acceptance_criteria>
  <done>The camera global state is gone, MoveNet loads exactly once at app boot, the SSE endpoint is renamed in lockstep with the frontend, and the test client confirms the new wiring. The old Camera class and camera.py file are deleted. Mongo handlers remain in routes.py (Plan C migrates them).</done>
</task>

</tasks>

<verification>
- `grep -rn "global cam\|global exercise" backend/app/` returns 0 matches
- `grep -rn "pushup_data_stream" backend/ frontend/src/` returns 0 matches
- `grep -rn "/api/exercise_data_stream" backend/app/ frontend/src/` returns at least 2 matches (one backend handler + one frontend consumer)
- `grep -c "hub.load" backend/app/__init__.py` >= 1; `grep -c "hub.load" backend/pose_estimation/Perceiver.py` == 0
- `grep -c "from flask" backend/app/services/camera_service.py` == 0
- `find backend -name 'camera.py' -path 'backend/camera.py'` returns empty (file is deleted)
- Routes in camera_bp each have a body under 15 lines (manual line count; REF-04 budget — Plan C generalizes the rule)
- `cd backend && python -m pytest tests/ -x -q` exits 0
- `cd frontend && npx tsc --noEmit` exits 0 and `cd frontend && npx vitest run` exits 0 (REF-13 still satisfied)
- Manual smoke (developer): `python backend/run.py` boots; logs show a single MoveNet load message; selecting an exercise in the dashboard starts a worker; MJPEG and SSE both stream; stop_camera releases the device; restarting and selecting a different exercise replaces the worker without leaking the device.
</verification>

<success_criteria>
- REF-01: no module-level mutable globals for camera/exercise anywhere in `backend/app/` (verifiable by grep).
- REF-02: every camera lifecycle runs in a `daemon=True` thread inside `CameraWorker`; HTTP handlers only call `camera_service.get_frame` / `get_latest_data`.
- REF-03: `tensorflow_hub.load` is called exactly once during application startup; subsequent camera sessions reuse `app.perceiver` via constructor injection.
- REF-12: `/api/pushup_data_stream` is gone everywhere (backend + frontend); `/api/exercise_data_stream` is live and the frontend EventSource targets it.
- Plan A's tests still pass; the dev smoke loop still works end-to-end.
</success_criteria>

<output>
Create `.planning/phases/01-backend-refactor/01-B-SUMMARY.md` when done. Summary must include: line counts of each new file, list of every grep-confirmed removal, the exact `_session_id()` value used (`'default'`) as a flagged Phase 2 seam, and confirmation that no Phase 2 concerns (CORS, cookies, DEBUG, @login_required) were touched.
</output>
