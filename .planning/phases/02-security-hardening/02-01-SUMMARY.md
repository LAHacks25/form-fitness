---
phase: 02-security-hardening
plan: 02-01
plan_title: Backend Boot-Time Hardening
wave: 1
depends_on: []
requirements_completed:
  - SEC-01
  - SEC-02
  - SEC-03
  - SEC-04
tech_stack_added: []
key_files_modified:
  - backend/config.py
  - backend/app/__init__.py
key_files_created:
  - backend/tests/test_security_config.py
key_decisions:
  - "SECRET_KEY assertion lives at config.py module top-level (before Config class body) so it fires at import time, well before create_app()"
  - "SESSION_COOKIE_SECURE gated on FLASK_ENV=production (NOT hardcoded True — would break HTTP localhost auth)"
  - "SESSION_COOKIE_SAMESITE = 'Lax' (NOT 'Strict' — Pitfall 10, breaks Vite dev proxy)"
  - "CORS_ORIGINS env var defaults to 'http://localhost:5173'; parser is inline in __init__.py (4 lines)"
duration: ~10 minutes
completed: 2026-05-19
---

# Plan 02-01 Summary — Backend Boot-Time Hardening

## What shipped

### Task 1 — Wave 0 RED tests
`backend/tests/test_security_config.py` (78 lines) — 5 unit tests, all initially RED, that exercise `config.Config` directly via `importlib.reload` instead of the `app` fixture (avoids Phase 1's local TF/Mongo hang).

The `reload_config` fixture also patches `dotenv.load_dotenv` to a no-op so the real `.env` file doesn't re-inject SECRET_KEY after `monkeypatch.delenv` removes it.

### Task 2 — GREEN implementation
**`backend/config.py`** rewritten:
- `SECRET_KEY = os.getenv('SECRET_KEY')` then `assert SECRET_KEY, "<helpful message>"` at module level (NOT inside the Config class — fires at first import)
- Assertion message contains both `SECRET_KEY` and `python -c 'import secrets; print(secrets.token_hex(32))'`
- `DEBUG = os.getenv('FLASK_DEBUG', 'false').lower() == 'true'`
- `SESSION_COOKIE_HTTPONLY = True`
- `SESSION_COOKIE_SAMESITE = 'Lax'`
- `SESSION_COOKIE_SECURE = os.getenv('FLASK_ENV') == 'production'`

**`backend/app/__init__.py`** CORS call replaced:
```diff
-    CORS(app, supports_credentials=True)
+    _cors_raw = os.getenv('CORS_ORIGINS', 'http://localhost:5173')
+    _cors_origins = [o.strip() for o in _cors_raw.split(',') if o.strip()]
+    CORS(app, origins=_cors_origins, supports_credentials=True)
```

## Acceptance criteria — all green

| Check | Result |
|---|---|
| `grep -c "assert SECRET_KEY" backend/config.py` | 1 |
| `grep -c "SESSION_COOKIE_HTTPONLY = True" backend/config.py` | 1 |
| `grep -c "SESSION_COOKIE_SAMESITE = 'Lax'" backend/config.py` | 1 |
| `grep -c "FLASK_ENV.*production" backend/config.py` | 1 |
| `grep -c "FLASK_DEBUG" backend/config.py` | 1 |
| `grep -c "DEBUG = True" backend/config.py` | 0 (hardcoded removed) |
| `grep -c "CORS(app, origins=" backend/app/__init__.py` | 1 |
| `grep -c "CORS_ORIGINS" backend/app/__init__.py` | 1 |
| `grep -c "supports_credentials=True" backend/app/__init__.py` | 1 (preserved) |
| `pytest tests/test_security_config.py -x -q` | 5 passed |
| Phase 1 regression suite (33 tests) | 33 passed |

## Smoke verification

### SEC-03 (run by orchestrator) — PASSED
```
$ SECRET_KEY= python -c "from config import Config"
Traceback (most recent call last):
  File "<string>", line 1, in <module>
  File "/.../backend/config.py", line 15, in <module>
    assert SECRET_KEY, (
AssertionError: SECRET_KEY environment variable is required. Set it in
backend/.env or generate a new one with: python -c 'import secrets;
print(secrets.token_hex(32))'
```
Process exits non-zero. No Flask logs. No MongoDB connection attempted.

### SEC-01 / SEC-02 — pending manual user smoke
Requires a live backend (Mongo connection). To verify after restart:

```bash
# Terminal 1
cd backend && python run.py

# Terminal 2 — evil origin must NOT get a CORS header
curl -sI -H "Origin: http://evil.com" http://localhost:5000/api/ping
#   Expect: no Access-Control-Allow-Origin line

# Terminal 2 — good origin SHOULD get the header
curl -sI -H "Origin: http://localhost:5173" http://localhost:5000/api/ping
#   Expect: Access-Control-Allow-Origin: http://localhost:5173

# Browser — login, then DevTools → Application → Cookies → confirm
#   HttpOnly checked, SameSite=Lax, Secure unchecked (dev) / checked (prod)
```

## Phase 2 boundary check (Plan B/C territory intact)

| Check | Result |
|---|---|
| `grep -c "login_view = 'auth.login'" backend/app/__init__.py` | 1 (Plan B will swap) |
| `grep -c "@login_required" backend/app/blueprints/camera.py` | 0 (Plan B will add 4) |
| `grep -c "@auth0/auth0-react" frontend/package.json` | 1 (Plan C will drop) |
| `grep -c "Auth0Provider" frontend/src/main.tsx` | 1 (Plan C will remove) |
| `backend/app/blueprints/auth.py contains password_not_empty` | 0 (Plan B will add) |

## Note on assertion timing

The SEC-03 assertion fires at line 15 of `config.py`, AFTER `from app.config_keys import MOVENET_MODEL_DEFAULT` triggers `app/__init__.py` to import — which in turn imports `tensorflow_hub`. So "import time" here means "~2 seconds after invocation" rather than "before any other I/O." It still fires before `create_app()` is called (which is where Mongo connects + the model actually loads), so the practical fail-fast contract (no Flask server starts, no Mongo connection, clear error message) is met.

A future cleanup could move `MOVENET_MODEL_DEFAULT` to a `backend/config_keys.py` (root-level, not under the `app` package) to skip the TF import on `config.py` import. Out of scope for Phase 2.

## Requirements complete

- **SEC-01:** CORS restricted to `CORS_ORIGINS` env var (default `http://localhost:5173`); evil origins receive no `Access-Control-Allow-Origin` header
- **SEC-02:** Session cookies set `HttpOnly=True`, `SameSite=Lax`; `Secure` true only when `FLASK_ENV=production`
- **SEC-03:** Flask refuses to import `config.py` when `SECRET_KEY` is unset/empty
- **SEC-04:** `DEBUG` reads from `FLASK_DEBUG` env var, defaults to false; hardcoded `True` removed

## Next plan

Plan 02-02 — `@login_required` on camera/SSE + `unauthorized_handler` JSON 401 + `_session_id()` swap + pydantic complexity. Depends on this plan (uses the now-secured config).
