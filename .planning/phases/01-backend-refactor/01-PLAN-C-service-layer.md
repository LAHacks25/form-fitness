---
phase: 01-backend-refactor
plan: C
type: execute
wave: 3
depends_on:
  - 01-A
  - 01-B
files_modified:
  - backend/environment.yml
  - backend/app/__init__.py
  - backend/app/extensions.py
  - backend/app/routes.py
  - backend/app/auth_routes.py
  - backend/app/user_model.py
  - backend/app/models/__init__.py
  - backend/app/models/user.py
  - backend/app/repositories/__init__.py
  - backend/app/repositories/user_repository.py
  - backend/app/repositories/workout_repository.py
  - backend/app/services/__init__.py
  - backend/app/services/auth_service.py
  - backend/app/services/workout_service.py
  - backend/app/services/pose_service.py
  - backend/app/schemas/__init__.py
  - backend/app/schemas/auth.py
  - backend/app/schemas/camera.py
  - backend/app/schemas/workout.py
  - backend/app/blueprints/auth.py
  - backend/app/blueprints/workout.py
  - backend/app/blueprints/camera.py
  - backend/app/blueprints/main.py
  - backend/tests/test_blueprints_validation.py
  - backend/tests/test_auth_service.py
  - backend/tests/test_workout_service.py
autonomous: true
requirements:
  - REF-04
  - REF-05
  - REF-06
must_haves:
  truths:
    - "Every Flask blueprint handler is at most 15 lines of code (REF-04 size budget)"
    - "Service modules (auth_service, workout_service, pose_service, camera_service) contain zero `from flask` or `import flask` imports"
    - "Pymongo is imported only inside repository modules — blueprints and services never call pymongo directly"
    - "Pydantic BaseModel.model_validate is called at the blueprint boundary for every JSON-body endpoint (register, login, send_string, mongowrite)"
    - "An empty or malformed request body to /api/auth/register returns HTTP 422 with a JSON `errors` array — not HTTP 500"
    - "The module-level `bcrypt = Bcrypt()` instance in auth_routes is gone — only the app-bound `current_app.bcrypt` is used"
    - "user_model.py is replaced by models/user.py; old import path no longer resolves"
    - "auth_routes.py and routes.py are deleted — blueprints live exclusively under app/blueprints/"
  artifacts:
    - path: "backend/app/blueprints/auth.py"
      provides: "auth_bp Blueprint — register, login, logout, profile, update_profile, check_auth — each handler <15 lines"
      contains: "auth_bp = Blueprint"
    - path: "backend/app/blueprints/workout.py"
      provides: "workout_bp — /api/mongoget, /api/mongowrite"
      contains: "workout_bp = Blueprint"
    - path: "backend/app/blueprints/main.py"
      provides: "main_bp — /api/ping (the only non-feature route)"
      contains: "main_bp = Blueprint"
    - path: "backend/app/services/auth_service.py"
      provides: "AuthService.register(), AuthService.login() — pure logic, no Flask imports"
      contains: "class AuthService"
    - path: "backend/app/services/workout_service.py"
      provides: "WorkoutService.list_for_user(), WorkoutService.save_for_user()"
      contains: "class WorkoutService"
    - path: "backend/app/services/pose_service.py"
      provides: "exercise_cls_for(name) helper — wraps the exercise_map lookup"
      contains: "def exercise_cls_for"
    - path: "backend/app/repositories/user_repository.py"
      provides: "UserRepository — the only place find_one({'email':...}) and insert_one are called for users"
      contains: "class UserRepository"
    - path: "backend/app/repositories/workout_repository.py"
      provides: "WorkoutRepository — the only place workout map updates touch pymongo"
      contains: "class WorkoutRepository"
    - path: "backend/app/schemas/auth.py"
      provides: "RegisterRequest, LoginRequest — pydantic BaseModel with EmailStr + min-length password (Plan C minimum; Phase 2 SEC-05 extends)"
      contains: "class RegisterRequest"
    - path: "backend/app/schemas/workout.py"
      provides: "WorkoutCreateRequest, ExerciseEntry"
      contains: "class WorkoutCreateRequest"
    - path: "backend/app/schemas/camera.py"
      provides: "ExerciseSelectRequest — Literal['pushups','legraise','shoulderpress']"
      contains: "Literal"
    - path: "backend/app/extensions.py"
      provides: "bcrypt and login_manager extension singletons — initialized lazily by create_app"
      contains: "bcrypt = Bcrypt()"
    - path: "backend/app/models/user.py"
      provides: "User(UserMixin) — moved from user_model.py with no behavior change"
      contains: "class User(UserMixin)"
  key_links:
    - from: "backend/app/__init__.py::create_app"
      to: "@app.errorhandler(ValidationError)"
      via: "registered handler returns (jsonify({'errors': e.errors(...)}), 422)"
      pattern: "errorhandler\\(ValidationError\\)"
    - from: "backend/app/blueprints/auth.py::register"
      to: "RegisterRequest.model_validate"
      via: "validate before any DB call"
      pattern: "RegisterRequest\\.model_validate"
    - from: "backend/app/blueprints/auth.py"
      to: "current_app.bcrypt"
      via: "no module-level bcrypt instance"
      pattern: "current_app\\.bcrypt"
    - from: "backend/app/services/auth_service.py"
      to: "UserRepository"
      via: "constructor injection — service does not import pymongo"
      pattern: "from \\.\\.repositories\\.user_repository import"
    - from: "backend/app/services/workout_service.py"
      to: "WorkoutRepository"
      via: "constructor injection"
      pattern: "from \\.\\.repositories\\.workout_repository import"
---

<objective>
Finish the Phase 1 architecture by splitting `routes.py` and `auth_routes.py` into a clean blueprints / services / repositories / schemas layered structure, adding pydantic validation at every JSON boundary, and registering the global `ValidationError → 422` handler.

Purpose: Plans A and B fixed bugs and rebuilt the camera stack on a service. This plan generalizes that pattern to auth and workout, so every route handler is a thin HTTP adapter, all business logic lives in Flask-free service modules, all pymongo calls funnel through repositories, and every input is validated by pydantic — failing fast with a structured 422 instead of a 500 stack trace. After this plan, the backend matches the target file tree in RESEARCH.md and meets all five ROADMAP success criteria.

Output: A new `app/blueprints/{auth,workout,main}.py`, `app/services/{auth_service,workout_service,pose_service}.py`, `app/repositories/{user_repository,workout_repository}.py`, `app/schemas/{auth,workout,camera}.py`, `app/models/user.py`, `app/extensions.py`. Deletion of `app/auth_routes.py`, `app/routes.py`, `app/user_model.py`. Registration of `@app.errorhandler(ValidationError)` in `create_app()`. pydantic + email-validator added to `environment.yml`. Plan B's camera blueprint upgraded to use `ExerciseSelectRequest`. Phase 2 concerns (CORS, cookies, DEBUG, @login_required, SECRET_KEY assertion, Auth0 removal) explicitly NOT touched.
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
@.planning/phases/01-backend-refactor/01-B-SUMMARY.md

<interfaces>
<!-- Target file tree (post-Plan-C; from RESEARCH.md "Recommended Project Structure"). -->

backend/app/
├── __init__.py               # create_app(): wires extensions, registers blueprints + ValidationError handler
├── extensions.py             # bcrypt, login_manager singletons (NEW — extracted from __init__)
├── blueprints/
│   ├── __init__.py           # empty
│   ├── auth.py               # /api/auth/*
│   ├── camera.py             # /api/video_feed, /api/stop_camera, /api/send_string, /api/exercise_data_stream (from Plan B; UPGRADED here to use ExerciseSelectRequest)
│   ├── workout.py            # /api/mongoget, /api/mongowrite (moved from routes.py)
│   └── main.py               # /api/ping only
├── services/
│   ├── __init__.py
│   ├── auth_service.py       # AuthService.register, AuthService.login
│   ├── camera_service.py     # from Plan B — no changes here
│   ├── workout_service.py    # WorkoutService.list_for_user, WorkoutService.save_for_user
│   └── pose_service.py       # exercise_cls_for(name) lookup helper
├── repositories/
│   ├── __init__.py
│   ├── user_repository.py    # UserRepository (find_by_email, find_by_email_raw, find_by_id, create)
│   └── workout_repository.py # WorkoutRepository (list_by_user, insert_for_user)
├── schemas/
│   ├── __init__.py
│   ├── auth.py               # RegisterRequest, LoginRequest
│   ├── camera.py             # ExerciseSelectRequest
│   └── workout.py            # WorkoutCreateRequest, ExerciseEntry
└── models/
    ├── __init__.py
    └── user.py               # User(UserMixin) — moved from user_model.py

FILES TO DELETE at the end of Plan C:
  - backend/app/routes.py
  - backend/app/auth_routes.py
  - backend/app/user_model.py
(After deletion, grep for `from .routes` / `from .auth_routes` / `from .user_model` across backend/ — must return 0.)

Schema definitions (per RESEARCH.md Pattern 3):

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
  NOTE: REF-06 only requires that empty/malformed bodies return 422. The min-length and EmailStr enforcement is the
  pydantic-native way to do that (one schema doing both jobs); the more aggressive SEC-05 requirements (regex format
  checks beyond pydantic's EmailStr) live in Phase 2.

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

Service contracts (RESEARCH.md Pattern 5 — service modules MUST NOT import Flask):

  # backend/app/services/auth_service.py
  from ..repositories.user_repository import UserRepository
  from ..models.user import User
  class AuthService:
      def __init__(self, user_repo: UserRepository, bcrypt):
          self._repo = user_repo
          self._bcrypt = bcrypt
      def register(self, email: str, password: str) -> 'User':
          if self._repo.find_by_email_raw(email):
              raise ValueError('Email already registered')
          hashed = self._bcrypt.generate_password_hash(password).decode('utf-8')
          return self._repo.create({'email': email, 'password': hashed})
      def authenticate(self, email: str, password: str) -> 'User | None':
          doc = self._repo.find_by_email_raw(email)
          if not doc: return None
          if not self._bcrypt.check_password_hash(doc['password'], password): return None
          return User(doc)
  # NOTE: login_user(user) stays in the blueprint — it requires Flask request context.

  # backend/app/services/workout_service.py
  from ..repositories.workout_repository import WorkoutRepository
  class WorkoutService:
      def __init__(self, repo: WorkoutRepository): self._repo = repo
      def list_for_user(self, user_id: str) -> list[dict]: return self._repo.list_by_user(user_id)
      def save_for_user(self, user_id: str, payload: dict) -> str: return self._repo.insert_for_user(user_id, payload)

  # backend/app/services/pose_service.py
  def exercise_cls_for(name: str, exercise_map: dict):
      if name not in exercise_map:
          raise KeyError(f'Unknown exercise: {name}')
      return exercise_map[name]

Repository contracts (the ONLY place pymongo is called):

  # backend/app/repositories/user_repository.py — full signature:
  class UserRepository:
      def __init__(self, collection): self._col = collection
      def find_by_email_raw(self, email: str) -> dict | None: return self._col.find_one({'email': email})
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

  # backend/app/repositories/workout_repository.py — bridges the existing embedded-map storage shape:
  class WorkoutRepository:
      def __init__(self, collection): self._col = collection
      def list_by_user(self, user_id: str) -> list[dict]:
          doc = self._col.find_one({'_id': ObjectId(user_id)}, {'workouts': 1}) or {}
          out = []
          for _id, w in (doc.get('workouts') or {}).items():
              out.append({'id': str(w['_id']), 'title': w['title'], 'date': w['date'], 'exercises': w.get('exercises', [])})
          return out
      def insert_for_user(self, user_id: str, payload: dict) -> str:
          workout_id = ObjectId()
          self._col.update_one({'_id': ObjectId(user_id)}, {'$set': {f'workouts.{workout_id}': {'_id': workout_id, **payload}}})
          return str(workout_id)

Blueprint contracts (RESEARCH.md Pattern 3 — handlers under 15 lines, no try/except for ValidationError because the global handler catches it):

  # backend/app/blueprints/auth.py — register handler example (real handler shape):
  @auth_bp.post('/register')
  def register():
      body = RegisterRequest.model_validate(request.get_json(force=True) or {})
      user = current_app.auth_service.register(body.email, body.password)
      login_user(user)
      return jsonify({'message': 'Registration successful', 'user_id': user.id, 'email': user.email}), 201

  # backend/app/blueprints/workout.py — list handler example:
  @workout_bp.get('/api/mongoget')
  @login_required
  def list_workouts():
      workouts = current_app.workout_service.list_for_user(current_user.id)
      return jsonify(workouts=workouts), 200

create_app() additions in this plan (backend/app/__init__.py):
  - Move `bcrypt = Bcrypt()` and `login_manager = LoginManager()` to backend/app/extensions.py as unbound module-level singletons; init_app(app) called inside create_app
  - After all the Plan B model loading: wire the services
      user_col = client['FormFitness']['users']
      user_repo = UserRepository(user_col)
      workout_repo = WorkoutRepository(user_col)   # workouts are an embedded map on the user document
      app.auth_service = AuthService(user_repo, bcrypt)
      app.workout_service = WorkoutService(workout_repo)
  - Register the global ValidationError handler:
      from pydantic import ValidationError
      @app.errorhandler(ValidationError)
      def _handle_pydantic(exc):
          return jsonify({'errors': exc.errors(include_url=False)}), 422
  - Register new blueprints: auth_bp (url_prefix='/api/auth'), workout_bp (no prefix), main_bp (no prefix), camera_bp from Plan B (no prefix)
  - Remove imports `from .routes import main` and `from .auth_routes import auth` and `from .user_model import User` — replace with the new blueprint imports

Camera blueprint upgrade (from Plan B's camera.py):
  The /api/send_string handler currently does manual `received_message not in valid_exercises` validation. Upgrade it to:
    @camera_bp.post('/api/send_string')
    def send_string():
        body = ExerciseSelectRequest.model_validate(request.get_json(force=True) or {})
        current_app.camera_service.start_session(_session_id(), body.message, current_app.perceiver, current_app.exercise_map)
        return jsonify({'message': f'Received: {body.message}'}), 200
  Invalid `{"message":"yoga"}` now produces a pydantic ValidationError → 422 via the global handler (REF-06 in action).

environment.yml additions (under pip:):
  - pydantic==2.11.*
  - email-validator==2.*

CONCERNS.md tech-debt items closed in this plan:
  - "bcrypt Instantiated at Module Level in auth_routes.py" — auth_routes.py is deleted; the new auth blueprint uses current_app.bcrypt only.
  - "load_dotenv() Disabled" — already closed in Plan B; do not re-touch.
  - The misspelled `Perciever` class — RESEARCH.md says to defer; leave alone.

Phase 2 seams DELIBERATELY NOT TOUCHED (verified by grep at end of plan):
  - DEBUG = True in config.py (SEC-04)
  - CORS(app, supports_credentials=True) wildcard (SEC-01)
  - SESSION_COOKIE_* commented out (SEC-02)
  - SECRET_KEY = os.getenv('SECRET_KEY') without assertion (SEC-03)
  - Auth0 SDK in package.json + main.tsx wrapper (SEC-06)
  - @login_required on /api/video_feed, /api/exercise_data_stream (SEC-07) — `_session_id()` still returns 'default'
</interfaces>
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Build schemas, models, repositories, services (the Flask-free layers)</name>
  <files>backend/environment.yml, backend/app/models/__init__.py, backend/app/models/user.py, backend/app/repositories/__init__.py, backend/app/repositories/user_repository.py, backend/app/repositories/workout_repository.py, backend/app/services/auth_service.py, backend/app/services/workout_service.py, backend/app/services/pose_service.py, backend/app/schemas/__init__.py, backend/app/schemas/auth.py, backend/app/schemas/camera.py, backend/app/schemas/workout.py, backend/tests/test_auth_service.py, backend/tests/test_workout_service.py</files>
  <read_first>
    - .planning/phases/01-backend-refactor/01-RESEARCH.md (Patterns 3 and 5 — service modules + schema definitions)
    - backend/app/user_model.py (current User class — 21 lines; copy verbatim into models/user.py, no behavior change)
    - backend/app/auth_routes.py (current register/login logic — the source of the AuthService.register/authenticate method bodies)
    - backend/app/routes.py post-Plan-B (current mongowrite/mongoget logic — the source of WorkoutRepository.insert_for_user / list_by_user method bodies)
    - backend/environment.yml (add pydantic + email-validator to the pip section without touching conda entries)
    - backend/tests/conftest.py (the `client` and `app` fixtures these tests will reuse)
  </read_first>
  <behavior>
    - `from app.models.user import User` resolves and yields a class identical in behavior to the old user_model.User (same `id`, `email`, `get_by_id`, `get_by_email` semantics).
    - UserRepository(mock_collection).find_by_email_raw('x@y.z') calls collection.find_one with `{'email': 'x@y.z'}`. UserRepository.create({'email':...,'password':...}) calls insert_one and returns a User with the inserted _id populated.
    - WorkoutRepository.list_by_user('user1') queries find_one with the right filter and reshapes the embedded `workouts` map into a list with `id`, `title`, `date`, `exercises` keys. WorkoutRepository.insert_for_user('user1', {...}) calls update_one with the right $set path and returns a string ObjectId.
    - AuthService.register('new@x.com', 'longpassword') with a mock repo and mock bcrypt: calls bcrypt.generate_password_hash, then repo.create with the hashed password; returns the created User. AuthService.register against an existing email raises ValueError.
    - AuthService.authenticate('e', 'p') with valid credentials returns a User; with invalid returns None.
    - WorkoutService.list_for_user(user_id) returns whatever the repo returns; WorkoutService.save_for_user(user_id, payload) returns the repo's inserted-id string.
    - RegisterRequest.model_validate({}) raises ValidationError. RegisterRequest.model_validate({'email':'x@y.z','password':'shortpw'}) raises ValidationError because password<8. RegisterRequest.model_validate({'email':'x@y.z','password':'longpassword'}) succeeds.
    - ExerciseSelectRequest.model_validate({'message':'yoga'}) raises; with 'pushups' succeeds.
    - No file under `backend/app/services/` or `backend/app/repositories/` contains the string `from flask` or `import flask`.
  </behavior>
  <action>
    Append to `backend/environment.yml` under the existing pip: section: `- pydantic==2.11.*` and `- email-validator==2.*`. Do not reorder existing lines.

    Create the package skeletons: `backend/app/models/__init__.py`, `backend/app/repositories/__init__.py`, `backend/app/schemas/__init__.py` (all empty). The `backend/app/services/__init__.py` was created in Plan B — leave it alone.

    Create `backend/app/models/user.py`: copy the contents of `backend/app/user_model.py` verbatim. Adjust internal imports only if needed (`from bson.objectid import ObjectId` stays). DO NOT delete `backend/app/user_model.py` yet — that happens in Task 2 after the new blueprints import the new path. Keep both files temporarily so the old auth_routes still works during the transition window.

    Create `backend/app/repositories/user_repository.py` and `backend/app/repositories/workout_repository.py` per the contracts in <interfaces>. Both modules take a pymongo collection in the constructor — the collection comes from create_app (`client['FormFitness']['users']`). Workouts are stored as an embedded map on the user document (matching the current schema in routes.py mongowrite/mongoget) — do not introduce a separate workouts collection.

    Create `backend/app/services/auth_service.py` and `backend/app/services/workout_service.py` and `backend/app/services/pose_service.py` per the contracts in <interfaces>. Verify by `grep -c "from flask" backend/app/services/*.py` returning 0.

    Create the three schema files under `backend/app/schemas/` per the contracts in <interfaces>. RegisterRequest enforces EmailStr and a password min-length of 8. LoginRequest does NOT enforce min-length (only email format) — login validates credentials against the stored hash, not against an arbitrary length rule. ExerciseSelectRequest uses `typing.Literal` for the three exercise names. WorkoutCreateRequest has an optional exercises list.

    Write `backend/tests/test_auth_service.py`: unit tests using Mock repo + Mock bcrypt. Cover (a) register with existing email raises ValueError; (b) register with new email calls bcrypt.generate_password_hash and repo.create; (c) authenticate with bad email returns None; (d) authenticate with bad password returns None; (e) authenticate with valid creds returns a User.

    Write `backend/tests/test_workout_service.py`: unit tests using a Mock WorkoutRepository. Cover list_for_user and save_for_user delegation. Also add a test that validates schema rejection — RegisterRequest({}) raises ValidationError; RegisterRequest({'email':'bad','password':'short'}) raises; RegisterRequest({'email':'good@x.com','password':'longpassword'}) succeeds. Same pattern for ExerciseSelectRequest.
  </action>
  <verify>
    <automated>cd backend && python -m pytest tests/test_auth_service.py tests/test_workout_service.py -x -q && [ "$(grep -rc 'from flask\|^import flask' app/services/ app/repositories/ app/schemas/ app/models/ 2>/dev/null | grep -v ':0$' | wc -l | tr -d ' ')" = "0" ] && grep -q "class RegisterRequest" app/schemas/auth.py && grep -q "Literal" app/schemas/camera.py && grep -q "class AuthService" app/services/auth_service.py && grep -q "class UserRepository" app/repositories/user_repository.py && grep -q "pydantic" environment.yml</automated>
  </verify>
  <acceptance_criteria>
    - Files exist: `backend/app/models/user.py`, `backend/app/services/{auth_service,workout_service,pose_service}.py`, `backend/app/repositories/{user_repository,workout_repository}.py`, `backend/app/schemas/{auth,camera,workout}.py`
    - `grep -rc "from flask" backend/app/services/` returns 0
    - `grep -rc "from flask" backend/app/repositories/` returns 0
    - `grep -rc "from flask" backend/app/schemas/` returns 0
    - `grep -rc "pymongo\|find_one\|insert_one\|update_one" backend/app/services/` returns 0 (services do NOT call pymongo)
    - `grep -c "class RegisterRequest" backend/app/schemas/auth.py` >= 1
    - `grep -c "EmailStr" backend/app/schemas/auth.py` >= 1
    - `grep -c "Literal" backend/app/schemas/camera.py` >= 1
    - `grep -c "class AuthService" backend/app/services/auth_service.py` >= 1
    - `grep -c "class UserRepository" backend/app/repositories/user_repository.py` >= 1
    - `grep -c "pydantic" backend/environment.yml` >= 1
    - Command: `cd backend && python -m pytest tests/test_auth_service.py tests/test_workout_service.py -x -q` exits 0
  </acceptance_criteria>
  <done>The Flask-free layers (models/, repositories/, services/, schemas/) exist and are unit-tested. pydantic and email-validator are declared in environment.yml. The old user_model.py and routes.py still exist (Task 2 deletes them).</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Build blueprints, wire create_app, register 422 handler, delete legacy files</name>
  <files>backend/app/extensions.py, backend/app/__init__.py, backend/app/blueprints/auth.py, backend/app/blueprints/workout.py, backend/app/blueprints/main.py, backend/app/blueprints/camera.py, backend/app/routes.py, backend/app/auth_routes.py, backend/app/user_model.py, backend/tests/test_blueprints_validation.py</files>
  <read_first>
    - backend/app/__init__.py post-Plan-B (the file to extend — note Plan B already added `app.perceiver`, `app.exercise_map`, `app.camera_service`)
    - backend/app/blueprints/camera.py post-Plan-B (the send_string handler needs to be upgraded to use ExerciseSelectRequest)
    - backend/app/auth_routes.py (the source of the register/login/logout/profile/update_profile/check_auth route bodies — copy logic shape, not Flask-specific blocks)
    - backend/app/routes.py post-Plan-B (still has /api/ping, /api/mongowrite, /api/mongoget — move these into main_bp and workout_bp respectively)
    - backend/app/user_model.py and backend/app/models/user.py (confirm models/user.py was created in Task 1)
    - .planning/phases/01-backend-refactor/01-RESEARCH.md (Pattern 3 — blueprint handler shape; the register example specifically)
    - .planning/phases/01-backend-refactor/01-VALIDATION.md (Per-Task Verification Map — REF-06 lists this test file)
  </read_first>
  <behavior>
    - `POST /api/auth/register` with body `{}` returns HTTP 422 with response JSON containing key `errors` (a list). It does NOT return 500.
    - `POST /api/auth/register` with `{"email":"new@x.com","password":"longpassword"}` returns 201 with `user_id` and `email`, and the user is logged in (session cookie set).
    - `POST /api/auth/login` with malformed body returns 422; with a valid registered user returns 200; with a wrong password returns 401.
    - `GET /api/auth/profile` (authenticated) returns 200 with `username` key whose value is None for users without a username field (Plan A's fix still applies — same getattr fallback in the new blueprint).
    - `POST /api/send_string` with `{"message":"yoga"}` returns 422 (via the global ValidationError handler, not the manual 400 from Plan B).
    - `POST /api/send_string` with `{"message":"pushups"}` returns 200 and starts a camera session.
    - `GET /api/mongoget` (authenticated) returns 200 with `workouts` list (from WorkoutService).
    - `POST /api/mongowrite` (authenticated) with a valid WorkoutCreateRequest body returns 201 with `inserted_id`; with `{}` or missing fields returns 422.
    - `GET /api/ping` returns `{"message":"pong from Flask!"}`.
    - Every handler in the four blueprint files is at most 15 lines of code (REF-04 budget; count from `def` line to the last return).
    - Files deleted: `backend/app/routes.py`, `backend/app/auth_routes.py`, `backend/app/user_model.py`. `grep -rn "from .routes\|from .auth_routes\|from .user_model" backend/app/` returns 0.
    - `grep "bcrypt = Bcrypt()" backend/app/` returns matches ONLY in `backend/app/extensions.py` (the unbound singleton) — never in a blueprint or service module.
  </behavior>
  <action>
    Create `backend/app/extensions.py` exporting `bcrypt = Bcrypt()` and `login_manager = LoginManager()` as unbound module-level singletons (no app argument). Update `backend/app/__init__.py` to import these and call `bcrypt.init_app(app)` and `login_manager.init_app(app)` inside create_app. Replace the `bcrypt = Bcrypt(app)` and `login_manager = LoginManager(app)` lines accordingly. Set `app.bcrypt = bcrypt` and the `@login_manager.user_loader` callback (now uses `User.get_by_id` from `models.user`).

    Create `backend/app/blueprints/main.py` exposing `main_bp = Blueprint('main', __name__)` with one route — `/api/ping`. Each handler under 15 lines.

    Create `backend/app/blueprints/auth.py` exposing `auth_bp = Blueprint('auth', __name__)` with six routes — `/register` POST, `/login` POST (and GET returning 401 for compatibility with the existing client), `/logout` GET, `/profile` GET (with `@login_required`), `/update_profile` PUT (with `@login_required`), `/check_auth` GET. Each handler uses `RegisterRequest.model_validate(request.get_json(force=True) or {})` or `LoginRequest.model_validate(...)` at the boundary, then calls `current_app.auth_service.{register,authenticate}`, then `login_user(user)` for register/login. The /profile route uses `getattr(current_user, 'username', None)` (preserves Plan A's REF-08 fix). Do NOT instantiate Bcrypt() at module level — use `current_app.bcrypt` only via the injected service. Register the blueprint in create_app with `url_prefix='/api/auth'`.

    Create `backend/app/blueprints/workout.py` exposing `workout_bp = Blueprint('workout', __name__)` with two routes — `/api/mongoget` GET (with `@login_required`) and `/api/mongowrite` POST (with `@login_required`). The POST handler validates with `WorkoutCreateRequest.model_validate(request.get_json(force=True) or {})`, then calls `current_app.workout_service.save_for_user(current_user.id, body.model_dump())`. Each handler under 15 lines.

    Upgrade `backend/app/blueprints/camera.py` (the file Plan B created): change the /api/send_string handler to use `ExerciseSelectRequest.model_validate(...)` per the contract in <interfaces>. The other three routes (video_feed, stop_camera, exercise_data_stream) are unchanged. Confirm no route handler in this file exceeds 15 lines.

    Update `backend/app/__init__.py`:
      - Remove imports: `from .routes import main`, `from .auth_routes import auth`, `from .user_model import User`
      - Add imports: from .blueprints.main import main_bp; from .blueprints.auth import auth_bp; from .blueprints.workout import workout_bp; from .blueprints.camera import camera_bp; from .models.user import User; from .services.auth_service import AuthService; from .services.workout_service import WorkoutService; from .repositories.user_repository import UserRepository; from .repositories.workout_repository import WorkoutRepository
      - In create_app(), after the MongoDB connection block, wire the services:
          user_col = client['FormFitness']['users']
          user_repo = UserRepository(user_col)
          workout_repo = WorkoutRepository(user_col)
          app.auth_service = AuthService(user_repo, bcrypt)
          app.workout_service = WorkoutService(workout_repo)
      - Register the global ValidationError handler:
          from pydantic import ValidationError
          @app.errorhandler(ValidationError)
          def _handle_pydantic(exc):
              return jsonify({'errors': exc.errors(include_url=False)}), 422
        Make sure `from flask import jsonify` is imported at the top.
      - Replace blueprint registrations:
          app.register_blueprint(main_bp)
          app.register_blueprint(auth_bp, url_prefix='/api/auth')
          app.register_blueprint(workout_bp)
          app.register_blueprint(camera_bp)
      - Do NOT touch CORS, SESSION_COOKIE_*, DEBUG, or SECRET_KEY assertion in this file (Phase 2 work).

    Delete the three legacy files:
      - `backend/app/routes.py`
      - `backend/app/auth_routes.py`
      - `backend/app/user_model.py`
    Before deleting each, run `grep -rn "from .routes\|from .auth_routes\|from .user_model\|from app.routes\|from app.auth_routes\|from app.user_model" backend/` and verify zero remaining importers outside the files being deleted. If any exist, halt and report.

    Write `backend/tests/test_blueprints_validation.py` using the `client` fixture. Cover the boundary cases listed in <behavior>: register with `{}` → 422; register with `{"email":"bad","password":"x"}` → 422; register with valid body → 201; login with malformed body → 422; send_string with `{"message":"yoga"}` → 422; send_string with `{"message":"pushups"}` → 200 (monkeypatch start_session); mongowrite with `{}` → 422 (use the client.session_transaction context manager to forge an authenticated session, or mock @login_required to allow the test through). The 422 responses must have JSON body containing key `errors`.
  </action>
  <verify>
    <automated>cd backend && python -m pytest tests/ -x -q && [ ! -f app/routes.py ] && [ ! -f app/auth_routes.py ] && [ ! -f app/user_model.py ] && [ "$(grep -rc 'from .routes\|from .auth_routes\|from .user_model' app/ 2>/dev/null | grep -v ':0$' | wc -l | tr -d ' ')" = "0" ] && grep -q "errorhandler(ValidationError)" app/__init__.py && grep -q "auth_bp" app/blueprints/auth.py && grep -q "workout_bp" app/blueprints/workout.py && grep -q "RegisterRequest.model_validate" app/blueprints/auth.py && grep -q "ExerciseSelectRequest.model_validate" app/blueprints/camera.py && [ "$(grep -rc 'bcrypt = Bcrypt()' app/blueprints/ app/services/ 2>/dev/null | grep -v ':0$' | wc -l | tr -d ' ')" = "0" ] && cd ../frontend && npx tsc --noEmit && npx vitest run</automated>
  </verify>
  <acceptance_criteria>
    - File does NOT exist: `backend/app/routes.py`
    - File does NOT exist: `backend/app/auth_routes.py`
    - File does NOT exist: `backend/app/user_model.py`
    - `grep -rc "from .routes\|from .auth_routes\|from .user_model" backend/app/` returns 0
    - File exists: `backend/app/blueprints/auth.py` contains literal `auth_bp` AND `RegisterRequest.model_validate` AND `getattr(current_user, 'username', None)`
    - File exists: `backend/app/blueprints/workout.py` contains literal `workout_bp` AND `WorkoutCreateRequest.model_validate` AND `@login_required`
    - File exists: `backend/app/blueprints/main.py` contains literal `main_bp` AND `/api/ping`
    - File exists: `backend/app/blueprints/camera.py` contains literal `ExerciseSelectRequest.model_validate`
    - File exists: `backend/app/extensions.py` contains literal `bcrypt = Bcrypt()`
    - `grep -rc 'bcrypt = Bcrypt()' backend/app/blueprints/ backend/app/services/ backend/app/repositories/` returns 0 (bcrypt instantiation lives only in extensions.py)
    - `grep -c "errorhandler(ValidationError)" backend/app/__init__.py` >= 1
    - `grep -c "app.auth_service = AuthService" backend/app/__init__.py` >= 1
    - `grep -c "app.workout_service = WorkoutService" backend/app/__init__.py` >= 1
    - Manual check: each route handler in `backend/app/blueprints/*.py` body is at most 15 lines (REF-04). Use `awk` per-function or read each file end-to-end as part of the executor's pre-commit pass.
    - Command: `cd backend && python -m pytest tests/ -x -q` exits 0
    - Command: `cd frontend && npx tsc --noEmit` exits 0
    - Command: `cd frontend && npx vitest run` exits 0
    - Smoke (developer): start `python backend/run.py`; POST `{}` to `/api/auth/register` via curl returns 422 with JSON `errors` array (NOT 500 with traceback); POST a valid registration returns 201; full Plan A/B smoke loop (login, dashboard, exercise selection, MJPEG + SSE, workout logger CRUD) still works; CORS + DEBUG + cookie flags untouched (verify with `grep` in config.py and __init__.py — see <verification>).
  </acceptance_criteria>
  <done>The blueprint/service/repository/schema layered structure is complete; pydantic validates every JSON input with a global 422 handler; legacy routes.py/auth_routes.py/user_model.py are deleted; every Plan A/B test still passes; Phase 2 seams remain intentionally untouched.</done>
</task>

</tasks>

<verification>
- `find backend/app -name 'routes.py' -o -name 'auth_routes.py' -o -name 'user_model.py'` returns nothing
- `grep -rc "from flask" backend/app/services/ backend/app/repositories/ backend/app/schemas/ backend/app/models/` returns 0 across all listed directories
- `grep -rc "pymongo\|find_one\|insert_one\|update_one\|update_many" backend/app/services/ backend/app/blueprints/` returns 0 (pymongo calls live only in repositories)
- `grep -c "errorhandler(ValidationError)" backend/app/__init__.py` >= 1
- `grep -c "RegisterRequest.model_validate\|LoginRequest.model_validate\|ExerciseSelectRequest.model_validate\|WorkoutCreateRequest.model_validate" backend/app/blueprints/` (across files) >= 4 (one per JSON-body endpoint)
- Phase 2 seam audit (these must still be present unchanged at end of Plan C — Phase 2 fixes them, not Phase 1):
    `grep -c "CORS(app, supports_credentials=True)" backend/app/__init__.py` == 1  (still wildcard — SEC-01)
    `grep -c "DEBUG = True" backend/config.py` == 1  (still hardcoded — SEC-04)
    `grep -c "# app.config\\['SESSION_COOKIE" backend/app/__init__.py` >= 1  (still commented — SEC-02)
    `grep -c "@login_required" backend/app/blueprints/camera.py` == 0  (still unauthenticated — SEC-07)
    `grep -c "@auth0/auth0-react" frontend/package.json` == 1  (still present — SEC-06)
- `cd backend && python -m pytest tests/ -x -q` exits 0 (all Plan A, B, C tests green)
- `cd frontend && npx tsc --noEmit && npx vitest run` exits 0
- Manual smoke (developer): `curl -X POST -H 'Content-Type: application/json' -d '{}' http://localhost:5000/api/auth/register` returns HTTP 422 with `{"errors":[...]}` body — not 500 with a traceback. All other ROADMAP success-criteria checks pass (multi-worker MJPEG, sub-15-line handlers, four bug fixes, single detect per frame, tsc strict).
</verification>

<success_criteria>
- REF-04: backend is restructured into blueprints / services / repositories / schemas; every route handler is ≤15 lines (manual review during PR commit); service modules have zero Flask imports (grep-verified).
- REF-05: AuthService, WorkoutService, PoseService exist as dedicated modules with the contracts in <interfaces>.
- REF-06: pydantic validates every JSON-input endpoint; `@app.errorhandler(ValidationError)` returns 422; verified by `curl` and by `tests/test_blueprints_validation.py`.
- Plans A and B remain green (no regressions in bug fixes or camera architecture).
- Phase 2 seams (CORS, cookies, DEBUG, SECRET_KEY assertion, Auth0, @login_required on camera) are intentionally still in their pre-fix state — Phase 2 closes them.
- All 5 ROADMAP.md Phase 1 success criteria are demonstrable: (1) multi-worker MJPEG works because CameraService is per-app not per-worker globals (manual gunicorn --workers 2 test post-Phase-3); (2) every handler <15 lines; (3) `curl -d '{}'` returns 422; (4) all four known bugs fixed; (5) one detect per frame + tsc strict + no `any`.
</success_criteria>

<output>
Create `.planning/phases/01-backend-refactor/01-C-SUMMARY.md` when done. Summary must list: every file created and deleted, the longest blueprint handler line count (REF-04 check), the grep counts for Flask/pymongo leak detection, confirmation that the Phase 2 seam audit grep counts match expected unchanged values, and which ROADMAP success criteria are now satisfied.
</output>
