# Codebase Concerns

**Analysis Date:** 2026-05-19

---

## Security Considerations

**CORS Wildcard — All Origins Allowed:**
- Risk: Any domain can make credentialed requests to the Flask API, enabling CSRF-like attacks.
- Files: `backend/app/__init__.py` line 45
- Current mitigation: None. `CORS(app, supports_credentials=True)` with no `origins=` restriction allows all domains.
- Recommendations: Set `origins=["http://localhost:5173", "https://your-production-domain.com"]`. The commented-out `SESSION_COOKIE_SAMESITE`, `SESSION_COOKIE_HTTPONLY`, and `SESSION_COOKIE_SECURE` lines (lines 47–49) must be uncommented and configured before production deployment.

**Hardcoded Auth0 Credentials in Source Code:**
- Risk: Auth0 `domain` and `clientId` are committed directly into `frontend/src/main.tsx` lines 11–12. While Auth0 client IDs are semi-public, committing them couples the codebase to a specific Auth0 tenant and leaks the tenant domain.
- Files: `frontend/src/main.tsx`
- Current mitigation: None. Values are hardcoded strings, not environment variables.
- Recommendations: Move to `VITE_AUTH0_DOMAIN` and `VITE_AUTH0_CLIENT_ID` environment variables read via `import.meta.env`.

**Auth0 SDK Imported But Never Used:**
- Risk: `@auth0/auth0-react` is installed and `Auth0Provider` wraps the entire app, but no component calls `useAuth0()` or any Auth0 hook. The actual authentication is handled by a separate custom Flask/session system. This is dead infrastructure that creates confusion about the auth model and pays the bundle cost for nothing.
- Files: `frontend/src/main.tsx`, `frontend/package.json`
- Current mitigation: N/A — the two auth systems simply do not interact.
- Recommendations: Remove `Auth0Provider` wrapper and `@auth0/auth0-react` dependency, or migrate fully to Auth0 and remove the custom Flask session auth.

**No Input Validation on Registration/Login Endpoints:**
- Risk: The `/api/auth/register` endpoint at `backend/app/auth_routes.py` lines 16–17 passes `email` and `password` directly from `request.get_json()` without checking for `None`, empty strings, email format, or minimum password length. A request with `{"email": null, "password": null}` will reach `bcrypt.generate_password_hash(None)` and cause a 500 server error, leaking a stack trace.
- Files: `backend/app/auth_routes.py`
- Current mitigation: None.
- Recommendations: Validate that `email` and `password` are non-null strings, validate email format, enforce minimum password length before any DB interaction.

**Session Cookies Missing HTTPOnly and Secure Flags:**
- Risk: Flask-Login session cookies will be readable by JavaScript and sent over HTTP without the commented-out flags. This enables XSS-based session theft and session hijacking over plain HTTP.
- Files: `backend/app/__init__.py` lines 47–49
- Current mitigation: Lines are commented out entirely — no protection set.
- Recommendations: Uncomment and set `SESSION_COOKIE_HTTPONLY = True`, `SESSION_COOKIE_SAMESITE = 'Lax'`, and `SESSION_COOKIE_SECURE = True` (for production HTTPS).

**`SECRET_KEY` Can Be `None` in Production:**
- Risk: `config.py` sets `SECRET_KEY = os.getenv('SECRET_KEY')`. If the env var is absent, Flask's secret key is `None`, which silently disables session signing and renders all session-based auth ineffective.
- Files: `backend/config.py`
- Current mitigation: None — no assertion or fallback.
- Recommendations: Add `assert SECRET_KEY, "SECRET_KEY environment variable is not set"` or raise on startup if the value is `None`.

---

## Known Bugs

**Search Filter Not Wired to Rendered List:**
- Symptoms: The search input in `WorkoutLogger` updates `query` state, and `filtered` is computed on line 125, but the workout list on line 166 iterates `workouts.map(...)` instead of `filtered.map(...)`. Searching never hides any workouts.
- Files: `frontend/src/pages/workoutlogger/workoutlogger.tsx` lines 125, 166
- Trigger: Type anything in the search box on the Workout Logger page — the list does not change.
- Workaround: None. Fix by changing line 166 from `{workouts.map(` to `{filtered.map(`.

**Double `perceiver.detect()` Call Per Frame in Pushups:**
- Symptoms: `Pushups.process()` calls `self.perceiver.detect(frame)` on line 29, then `update_reps()` calls `self.perceiver.detect(frame)` again on line 82. This runs the MoveNet model twice per frame, halving throughput.
- Files: `backend/pose_estimation/exercises/pushups.py` lines 29, 82
- Trigger: Any pushup session. CPU/GPU load is roughly doubled.
- Workaround: Remove the redundant `self.perceiver.detect(frame)` call from `update_reps()` since keypoints are already loaded by the `process()` call.

**Duplicate `/dashboard` Route Registered:**
- Symptoms: `App.tsx` registers `<Route path="/dashboard" element={<Dashboard />} />` twice (lines 16 and 20). React Router v7 will use the first match, making the second silently inert — but it creates maintenance confusion.
- Files: `frontend/src/App.tsx` lines 16, 20
- Trigger: Static — exists in source.
- Workaround: Remove the duplicate entry on line 20.

**`username` Accessed on `User` Object But Not a Model Attribute:**
- Symptoms: `auth_routes.py` line 95 returns `current_user.username` in the `/profile` response, but the `User` class in `user_model.py` never sets `self.username`. This raises `AttributeError` when a user without a `username` field in MongoDB calls `/api/auth/profile`.
- Files: `backend/app/auth_routes.py` line 95, `backend/app/user_model.py`
- Trigger: Any call to `GET /api/auth/profile` for users registered through the standard registration flow (which never sets `username`).
- Workaround: `check_auth` uses `getattr(current_user, 'username', None)` (line 128) as a safe fallback — the same pattern should be applied to the `profile` endpoint.

**`LogoutButton` Does Not Await Response Before Navigating:**
- Symptoms: `LogoutButton.tsx` line 12 calls `response.json()` without `await`. The variable `data` is a `Promise`, not the parsed response. Navigation happens immediately regardless of logout success. If the server returns an error, the user is redirected to `/` while still authenticated.
- Files: `frontend/src/components/LogoutButton.tsx` line 12
- Trigger: Clicking the Logout button.
- Workaround: None. Fix: change `const data = response.json()` to `const data = await response.json()`.

---

## Tech Debt

**Global Mutable State for Camera and Exercise in Flask:**
- Issue: `backend/app/routes.py` uses module-level `global cam` and `global exercise` variables (lines 10–11, 18, 31, 41, 91, 105). Flask development server is single-threaded, but any multi-worker or multi-threaded deployment (gunicorn, etc.) would have multiple workers each with their own globals, breaking camera state entirely.
- Files: `backend/app/routes.py`
- Impact: Not concurrent-safe. Cannot support multiple users simultaneously. State is shared across all sessions — one user's exercise selection affects all users.
- Fix approach: Move camera lifecycle to a request-scoped context, an app-level registry keyed by session/user ID, or a dedicated camera service.

**MoveNet Model Downloaded From TensorFlow Hub at Runtime:**
- Issue: `Perceiver.__init__()` calls `hub.load("https://tfhub.dev/google/movenet/singlepose/lightning/4")` every time a `Camera` is instantiated. This makes cold startup slow and requires internet access on the server. The model is re-downloaded if the TF Hub cache is cold.
- Files: `backend/pose_estimation/Perceiver.py` line 8
- Impact: 10–30 second startup delay on first camera open; fails entirely with no network access.
- Fix approach: Download the model once, commit the path to config, and load from local filesystem via `hub.load("path/to/local/model")`.

**`DEBUG = True` Hardcoded in Config:**
- Issue: `config.py` line 9 hardcodes `DEBUG = True` with no environment toggle. Flask debug mode enables the interactive debugger (which can execute arbitrary Python code via the browser), reloads on file changes, and leaks detailed tracebacks in HTTP responses.
- Files: `backend/config.py`
- Impact: Critical if ever deployed publicly.
- Fix approach: Change to `DEBUG = os.getenv('FLASK_DEBUG', 'false').lower() == 'true'`.

**`initialWorkouts` Dummy Data Left in WorkoutLogger:**
- Issue: `workoutlogger.tsx` lines 21–32 declare an `initialWorkouts` array with a hardcoded example workout dated `2025-06-10`. It is never used (state is initialized to `[]`), but it occupies lines in the file and will confuse future contributors.
- Files: `frontend/src/pages/workoutlogger/workoutlogger.tsx` lines 21–32
- Impact: Dead code. No runtime effect.
- Fix approach: Remove the `initialWorkouts` constant.

**`Evaluator.py` Is an Orphan Script Tagged "DO NOT USE":**
- Issue: `backend/Evaluator.py` begins with a docstring explicitly stating "DO NOT USE IN PROJECT IMPLEMENTATION — THIS IS AN EXAMPLE IMPLEMENTATION." It runs `cv2.VideoCapture` at module scope (lines 20–22), meaning importing it would open the camera immediately. It is not imported anywhere in the app, but it remains in the repo.
- Files: `backend/Evaluator.py`
- Impact: None at runtime, but it pollutes the repo and could confuse contributors.
- Fix approach: Delete the file or move it to a `scripts/` or `examples/` directory outside the importable package tree.

**Empty `package-lock.json` Files at Root and Backend:**
- Issue: `/package-lock.json` and `/backend/package-lock.json` both contain `{"packages": {}}` — they lock no dependencies. The root project has no `package.json`. These files are noise.
- Files: `package-lock.json`, `backend/package-lock.json`
- Impact: Confusing to contributors. `npm ci` in `backend/` would silently install nothing.
- Fix approach: Delete both files. The real lockfile is at `frontend/package-lock.json`.

**`bcrypt` Instantiated at Module Level in `auth_routes.py`:**
- Issue: `auth_routes.py` line 8 creates `bcrypt = Bcrypt()` without binding it to the Flask app. The properly initialized `bcrypt` instance lives at `app.bcrypt` (created in `__init__.py`). The module-level `Bcrypt()` works because Flask-Bcrypt can operate without app context for hashing, but it is misleading and bypasses the app factory pattern.
- Files: `backend/app/auth_routes.py` line 8, `backend/app/__init__.py` line 33
- Impact: Dual bcrypt instances. If app-level bcrypt config were ever set (e.g., rounds), the auth_routes instance would not respect it.
- Fix approach: Remove the module-level `bcrypt = Bcrypt()` and use `current_app.bcrypt` or import the `bcrypt` instance from `__init__.py`.

**`load_dotenv()` Disabled in `create_app()`:**
- Issue: `backend/app/__init__.py` line 13 has `# load_dotenv()` commented out. `config.py` calls `load_dotenv()` at import time, so `.env` is loaded when `config` is imported — but this is fragile ordering. If `config` were ever imported in a context where the CWD differs, `.env` would not be found.
- Files: `backend/app/__init__.py` line 13, `backend/config.py` line 4
- Impact: Low currently, but fragile.
- Fix approach: Uncomment `load_dotenv()` in `create_app()` with an explicit `dotenv_path` argument, and remove the bare `load_dotenv()` from `config.py`.

---

## Performance Bottlenecks

**MoveNet Runs at Full Frame Rate with No Throttling:**
- Problem: `gen_frames()` in `routes.py` yields every processed frame as fast as the camera can provide them. Each frame runs full MoveNet inference. There is no frame-skip or FPS cap.
- Files: `backend/app/routes.py` lines 17–27, `backend/camera.py` lines 18–34
- Cause: No throttle or sleep between frames; the `for frame in cam` loop is unbounded.
- Improvement path: Cap inference to 10–15 FPS by tracking frame timestamps and skipping inference on intermediate frames while still streaming the raw image.

**SSE Stream Polls Every 1 Second Regardless of Camera State:**
- Problem: `pushup_data_stream` in `routes.py` lines 92–99 runs `while True` with `time.sleep(1)`, emitting an error event every second when no camera is active. Clients that open the data stream before starting a recording receive a flood of error events.
- Files: `backend/app/routes.py` lines 89–101
- Cause: Unconditional polling loop with no backoff when `cam is None`.
- Improvement path: Add exponential backoff or a longer sleep interval (e.g., 5 s) when the camera is not active.

---

## Fragile Areas

**Camera Not Released on Server Restart or Exception:**
- Files: `backend/app/routes.py`, `backend/camera.py`
- Why fragile: If the Flask dev server crashes or is restarted with `cam` open, `cv2.VideoCapture` holds the camera device open at the OS level. The next server start may fail to open the camera (returns `ret=False`), leaving the user stuck until they physically reconnect the camera or reboot.
- Safe modification: Add a teardown signal handler (e.g., `atexit.register`) in `run.py` or `create_app()` to call `cam.cap.release()` on shutdown.
- Test coverage: No tests exist for camera lifecycle.

**`LegRaise.verify()` Has Asymmetric Confidence Thresholds:**
- Files: `backend/pose_estimation/exercises/legraise.py` line 67
- Why fragile: The condition `return leftC >= 0.3 or rightC >= 0.5` uses different thresholds for left (0.3) and right (0.5) sides. This is almost certainly unintentional and will cause inconsistent side selection behavior depending on camera angle. The `LegRaise.grade()` formula `gamma = betaAngle + (800/alphaAngle)` (line 75) also uses a magic constant `800` with no documented derivation, making tuning difficult.
- Safe modification: Normalize thresholds to the same value. Document the `800` constant with a comment explaining its empirical origin.
- Test coverage: No tests.

**`Perciever` Class Name Is a Persistent Typo:**
- Files: `backend/pose_estimation/Perceiver.py` line 6, `backend/camera.py` line 3
- Why fragile: The class is named `Perciever` (misspelled) but imported as `Perciever` everywhere. Any future developer adding an import will need to use the misspelled name or refactor all call sites.
- Safe modification: Rename to `Perceiver` across all files in a single commit.

---

## Test Coverage Gaps

**No Tests Exist Anywhere in the Codebase:**
- What's not tested: The entire backend (Flask routes, auth logic, pose estimation algorithms, camera integration) and entire frontend have zero test files.
- Files: All of `backend/` and `frontend/src/`
- Risk: Regressions in auth, rep counting logic, and API contracts are invisible. The `update_reps` distance threshold (`129` px in pushups, `300` px in legraise) is unchecked — changes to frame resolution or camera would silently break rep counting.
- Priority: High

---

## Missing Critical Features

**No Route Protection on the Frontend:**
- Problem: All routes in `App.tsx` are publicly accessible. Navigating directly to `/dashboard`, `/workouttracker`, or `/profile` while unauthenticated renders the components, which then fail their API calls with 401 errors. There is no redirect to `/login`.
- Blocks: Proper UX for unauthenticated users; currently shows broken states instead of redirecting.

**`/api/video_feed` and `/api/pushup_data_stream` Are Unauthenticated:**
- Problem: Camera and SSE endpoints have no `@login_required` decorator. Any unauthenticated client can open a camera stream.
- Files: `backend/app/routes.py` lines 29, 89
- Blocks: Any security boundary between authenticated and guest users on the pose estimation features.

**Filter Button in WorkoutLogger Is a No-Op:**
- Problem: The "Last 30 days" filter button in `workoutlogger.tsx` line 147 has `/* show filter */` as its click handler — the dropdown/filter UI was never implemented. The `filter` state is set but never applied to the workout list.
- Files: `frontend/src/pages/workoutlogger/workoutlogger.tsx` lines 36, 147–150
- Blocks: Date-based workout filtering.

---

*Concerns audit: 2026-05-19*
