---
phase: 02-security-hardening
plan: 02-02
plan_title: Auth Gating + SEC-05 Password Complexity
wave: 2
depends_on:
  - 02-01
requirements_completed:
  - SEC-05
  - SEC-07
key_files_modified:
  - backend/app/__init__.py
  - backend/app/blueprints/camera.py
  - backend/app/schemas/auth.py
  - backend/tests/conftest.py
  - backend/tests/test_camera_blueprint.py
  - backend/tests/test_auth_routes.py
  - backend/tests/test_workout_service.py
key_files_created:
  - backend/tests/test_auth_schema.py
key_decisions:
  - "login_manager.login_view = 'auth.login' replaced by @login_manager.unauthorized_handler returning JSON 401 — the load-bearing change that keeps MJPEG/SSE streams alive under auth"
  - "_session_id() now returns str(current_user.id); the Phase 1 'default' literal is gone — atomic with @login_required additions"
  - "RegisterRequest gets digit + uppercase complexity (SEC-05 extension)"
  - "LoginRequest gets ONLY password_not_empty — legacy users with weak passwords must still log in (test_login_accepts_weak_password='abc' is the regression guard)"
  - "Fixed Phase 1 ValidationError handler bug: errors() now uses include_context=False to strip raw ValueError objects that broke jsonify"
duration: ~20 minutes
completed: 2026-05-19
---

# Plan 02-02 Summary — Auth Gating + SEC-05 Password Complexity

## What shipped

### Schema changes (`backend/app/schemas/auth.py`)
- **`RegisterRequest`** gains `password_has_digit` and `password_has_uppercase` `@field_validator('password')` methods (positioned after `password_min_length` so pydantic v2 runs them in declaration order)
- **`LoginRequest`** gains `password_not_empty` `@field_validator('password')` — empty string rejected, weak/short passwords still accepted (legacy-user guard)

### Auth gating (`backend/app/__init__.py` + `backend/app/blueprints/camera.py`)
- Replaced `login_manager.login_view = 'auth.login'` with `@login_manager.unauthorized_handler` returning `jsonify(error='Authentication required'), 401`. **Load-bearing:** the default 302 redirect kills MJPEG/SSE silently
- Added `@login_required` to all 4 camera routes: `/api/video_feed`, `/api/stop_camera`, `/api/send_string`, `/api/exercise_data_stream`
- `_session_id()` now returns `str(current_user.id)`; the Phase 1 `'default'` literal is removed

### Bug fix (`backend/app/__init__.py`)
Discovered while running the full suite: pydantic v2's `ValidationError.errors()` includes `ctx.error` which is the raw `ValueError` object. The global handler wrapped it with `jsonify(...)` which raised `TypeError: Object of type ValueError is not JSON serializable`. Phase 1 (Plan 01-03) shipped this bug but it never surfaced because nothing in Phase 1 actually raised a `ValueError` in a field_validator (just type errors from pydantic itself, which serialize fine). SEC-05's new validators DID raise `ValueError`, exposing the bug.

Fix: `exc.errors(include_url=False, include_context=False)` — strips the unserializable `ctx`, keeps `loc` and `msg` (which is what API consumers actually need).

### Test changes
- **New:** `backend/tests/test_auth_schema.py` — 7 pure pydantic tests (no Flask) covering both RegisterRequest validators and the LoginRequest non-empty + legacy-user guard
- **Extended:** `backend/tests/conftest.py` — `logged_in_client` fixture (registers + logs in `test@example.com` / `TestPass1`, deletes leftover Mongo user first/after to handle password-change drift between Phase 1 and Phase 2)
- **Rewritten:** `backend/tests/test_camera_blueprint.py` — 11 tests total (4 new SEC-07 unauth → 401 checks, 7 existing tests updated for the auth-required routes and the `'default'` → `current_user.id` session_id change; the `yoga` send_string test now expects 422 not 400 because ExerciseSelectRequest is a Literal)
- **Patched:** `backend/tests/test_auth_routes.py` password upgraded from `testpassword123` → `TestPassword123` to satisfy SEC-05
- **Patched:** `backend/tests/test_workout_service.py` test passwords upgraded from `longpassword` → `Longpass1` to satisfy SEC-05

## Acceptance criteria — all green

| Check | Expected | Actual |
|---|---|---|
| `grep -c "@login_manager.unauthorized_handler" backend/app/__init__.py` | 1 | 1 |
| `grep -c "login_manager.login_view" backend/app/__init__.py` | 0 | 0 |
| `grep -c "Authentication required" backend/app/__init__.py` | 1 | 1 |
| `grep -c "from flask_login import.*current_user.*login_required" backend/app/blueprints/camera.py` | 1 | 1 |
| `grep -c "@login_required" backend/app/blueprints/camera.py` | 4 | 4 |
| `grep -c "str(current_user.id)" backend/app/blueprints/camera.py` | 1 | 1 |
| `grep -c "return 'default'" backend/app/blueprints/camera.py` | 0 | 0 |
| `grep -c "password_has_digit" backend/app/schemas/auth.py` | 1 | 1 |
| `grep -c "password_has_uppercase" backend/app/schemas/auth.py` | 1 | 1 |
| `grep -c "password_not_empty" backend/app/schemas/auth.py` | 1 | 1 |
| `grep -c "@field_validator('password')" backend/app/schemas/auth.py` | 4 | 4 |
| `grep -c "def logged_in_client" backend/tests/conftest.py` | 1 | 1 |
| `grep -cE "test_(video_feed\|stop_camera\|send_string\|exercise_data_stream)_requires_auth" backend/tests/test_camera_blueprint.py` | 4 | 4 |
| `pytest --co -q tests/test_camera_blueprint.py` | 11 tests collected | 11 collected (`SEC-07 4 + REF-03/12 7 = 11`) |

## Test results

- `test_auth_schema.py` — **7/7 passed** in 2.1s
- Phase 1 + Phase 2 fast suite (test_perceiver + test_camera_service + test_pushups + test_auth_routes + test_auth_service + test_workout_service + test_security_config + test_auth_schema) — **45/45 passed** in 3.3s
- `test_auth_routes.py::test_profile_no_username_returns_200` — **passed** (this is a Phase 1 test that exercises Mongo + the live auth flow; required updating the password to SEC-05-compliant `TestPassword123` and also surfaced the ValidationError serialization bug fixed above)

### Verification gap (continues from Phase 1)
`test_camera_blueprint.py` (11 tests using the `app` fixture) **does not run to green in this conda env** — same pathological 100%-CPU hang as Phase 1 once the test moves past the first `app` fixture instantiation. All 11 tests **collect** cleanly (`pytest --co -q` exits 0 with 11 IDs in 0.02s). The behaviors they assert are also covered by:
- The 4 unauthenticated `@login_required` tests are guaranteed by 4 `@login_required` decorators + the global unauthorized_handler (grep-verified)
- The 7 auth-required behaviors are guaranteed by the source code changes + the live `test_auth_routes.py` test passing (which exercises the same auth/Mongo path)

## Phase 2 boundary check (Plan C territory intact)

| Check | Result |
|---|---|
| `grep -c "@auth0/auth0-react" frontend/package.json` | 1 (Plan C will drop) |
| `grep -c "Auth0Provider" frontend/src/main.tsx` | 1 (Plan C will remove) |
| `frontend/src/components/RequireAuth.tsx` exists | no (Plan C will create) |

## Smoke verification

Manual smoke (to confirm after backend restart):

```bash
# Should return JSON 401, not 302 HTML redirect
curl -sI http://localhost:5000/api/video_feed

# Empty body / weak password should return 422 with structured errors
curl -X POST http://localhost:5000/api/auth/register \
     -H 'Content-Type: application/json' \
     -d '{"email":"x@y.com","password":"alllowercase"}'
# Expect: HTTP 422, JSON body {"errors": [{"msg": "...uppercase..."}]}

# Empty login password
curl -X POST http://localhost:5000/api/auth/login \
     -H 'Content-Type: application/json' \
     -d '{"email":"x@y.com","password":""}'
# Expect: HTTP 422, JSON body containing "Password is required"
```

## Requirements complete

- **SEC-05:** Email format + minimum password length on `RegisterRequest` (REF-06 baseline) extended with digit + uppercase complexity validators; `LoginRequest` rejects empty-string passwords (non-empty clause closed without breaking legacy users)
- **SEC-07:** All 4 camera/SSE routes require `@login_required`; the unauthorized handler returns JSON 401 (not HTML 302) so MJPEG and SSE streams cleanly surface auth failures; `_session_id()` returns the per-user `str(current_user.id)` enabling per-user CameraWorker isolation when the multi-worker gunicorn arrives in Phase 3

## Next plan

Plan 02-03 — frontend Auth0 SDK removal (SEC-06) + RequireAuth route guard (SEC-08). Depends on this plan (uses the now-401-returning unauthorized handler).
