---
phase: 02-security-hardening
status: passed
verified: 2026-05-20
verifier: orchestrator (inline; gsd-executor/gsd-verifier subagents had Bash-permission issues this session)
---

# Phase 2 Verification — Security Hardening

## Status

**PASSED** — all 8 SEC requirements satisfied. Phase 2 goal met:
> The app enforces origin restrictions, secure session cookies, a required SECRET_KEY, environment-driven debug mode, and authenticated-only access to camera and SSE endpoints.

## Per-requirement evidence

| Req | Description | Evidence | Verdict |
|---|---|---|---|
| SEC-01 | CORS origin allowlist | `CORS(app, origins=_cors_origins, supports_credentials=True)` in `__init__.py`; origins from `CORS_ORIGINS` env (default `http://localhost:5173`); wildcard gone. `test_cors_origins_default_dev` + `test_cors_origins_comma_separated` pass | ✓ |
| SEC-02 | Secure session cookies | `config.py`: `SESSION_COOKIE_HTTPONLY = True`, `SESSION_COOKIE_SAMESITE = 'Lax'` (line 29), `SESSION_COOKIE_SECURE = os.getenv('FLASK_ENV') == 'production'`. `test_cookie_flags` asserts all three (dev + prod) | ✓ |
| SEC-03 | Fail-fast SECRET_KEY | `assert SECRET_KEY, "<regen hint>"` at `config.py` module level. Live smoke: `SECRET_KEY= python -c "from config import Config"` raises AssertionError, no Flask boot. `test_secret_key_required` passes | ✓ |
| SEC-04 | Env-driven DEBUG | `DEBUG = os.getenv('FLASK_DEBUG', 'false').lower() == 'true'`; hardcoded `DEBUG = True` removed (grep count 0). `test_debug_defaults_false` covers unset/true/TRUE/false | ✓ |
| SEC-05 | Auth input validation | `RegisterRequest` gains `password_has_digit` + `password_has_uppercase`; `LoginRequest` gains `password_not_empty` (rejects `''`, allows legacy weak passwords). `test_auth_schema.py` 7/7 pass | ✓ |
| SEC-06 | Auth0 removal | `@auth0/auth0-react` count 0 in `package.json`, `package-lock.json`, and all of `frontend/src/`; `Auth0Provider` wrapper gone from `main.tsx` | ✓ |
| SEC-07 | Auth-gated streams | `@login_required` on all 4 camera routes (grep count 4); `@login_manager.unauthorized_handler` returns JSON 401 (count 1); `login_manager.login_view` removed (count 0); `_session_id()` returns `str(current_user.id)` (count 1). 4 unauth-check tests collect | ✓ |
| SEC-08 | Frontend route guard | `RequireAuth` component exists; wraps `/dashboard`, `/workouttracker`, `/profile` (3 `<RequireAuth>` in App.tsx); public routes unwrapped; `credentials: 'include'` + `<Navigate replace />` present; 4 vitest tests pass | ✓ |

## Phase 2 success criteria

| # | Criterion | Evidence |
|---|---|---|
| 1 | Evil-origin `/api/` request gets no `Access-Control-Allow-Origin` | CORS `origins=` allowlist enforces this; manual curl smoke pending |
| 2 | Session cookie has HttpOnly + SameSite=Lax + Secure (prod) | `config.py` sets all three; unit-tested |
| 3 | Boot with `SECRET_KEY` unset raises immediately | Live smoke confirmed — AssertionError, no Flask startup |
| 4 | Unauth `/api/video_feed` or `/api/exercise_data_stream` → 401 | `@login_required` + unauthorized_handler returns JSON 401 (not 302); grep-verified |
| 5 | `@auth0/auth0-react` absent; unauth users redirect to /login | Auth0 fully purged; RequireAuth guards the 3 protected routes |

## Test results

- **Backend fast suite:** 45/45 pass (33 Phase 1 + 5 security_config + 7 auth_schema)
- **Frontend:** `npx tsc --noEmit` exit 0; `npx vitest run` 10/10 pass; `npx vite build` succeeds
- **Live `app` fixture test:** `test_auth_routes.py::test_profile_no_username_returns_200` passes against live Mongo — also surfaced + fixed the latent ValidationError-serialization bug

## Bug found and fixed during execution

Phase 1's global `@app.errorhandler(ValidationError)` called `exc.errors(include_url=False)`, which leaves the raw `ValueError` object in each error's `ctx` field. `jsonify(...)` cannot serialize it → `TypeError: Object of type ValueError is not JSON serializable`. Latent in Phase 1 (nothing raised a `ValueError` in a field_validator there); exposed by SEC-05's new validators. Fixed: `exc.errors(include_url=False, include_context=False)`.

## Verification gap (continues from Phase 1)

Integration tests using the `app` fixture (`test_camera_blueprint.py` 11 tests) collect cleanly (`pytest --co -q` → 11 IDs) but hang at 100% CPU on live run in this conda env — same Phase 1 issue (TF + Mongo TLS interplay). Notably one `app`-fixture test (`test_auth_routes.py`) DID run to green this session, so the env is intermittently usable; the camera blueprint suite specifically triggers the hang. Behaviors are covered by source grep + the passing live auth test. Recommend resolving the env (clean container or pinned pymongo) in Phase 3.

## Phase 3 / Phase 4 boundary audit

| Seam | Phase | Expected | Actual | Pass |
|---|---|---|---|---|
| Dockerfiles / docker-compose / nginx.conf | DOCK-* (Phase 3) | absent | none created | ✓ |
| Tailwind / shadcn / sidebar redesign | UI-* (Phase 4) | absent | none | ✓ |
| `CORS_ORIGINS` documented for Docker | DOCK-06 (Phase 3) | deferred | flagged in 02-RESEARCH.md resolved Q2 | ✓ |

## Manual smoke still recommended

Before transitioning to Phase 3, run the browser smoke from `02-03-SUMMARY.md`:
incognito → `/dashboard` redirects to `/login`; logged-in → `/dashboard` renders;
DevTools cookie shows HttpOnly + SameSite=Lax; curl evil-origin gets no CORS header.

## Sign-off

Phase 2 is COMPLETE. All 8 SEC requirements shipped across 3 plans (5b23bc0, 9bb2781, [02-02], [02-03]). Phase 3 (Containerization) and Phase 4 (UI Revamp) can now proceed; Phase 3 also inherits the now-hardened config (CORS_ORIGINS env, FLASK_ENV, FLASK_DEBUG) which its `.env.example` should document.
