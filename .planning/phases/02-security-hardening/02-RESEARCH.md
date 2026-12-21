# Phase 2: Security Hardening — Research

**Researched:** 2026-05-19
**Domain:** Flask session security, CORS origin restriction, Flask-Login @login_required on streaming
endpoints, Pydantic schema hardening, React Router 7 protected routes
**Confidence:** HIGH

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| SEC-01 | CORS restricted to known origins — no wildcard | CORS origin list from `Config`, env-driven for prod; `CORS_ORIGINS` env var pattern |
| SEC-02 | Session cookies: `HTTPOnly=True`, `SameSite=Lax`, `Secure` gated on `ENV=production` | Flask `SESSION_COOKIE_*` keys in `Config`; Pitfall 10 confirms Lax is correct choice |
| SEC-03 | Flask startup asserts `SECRET_KEY` is set — never boots with `None` | Assertion placement in `Config` class body; user-facing error text |
| SEC-04 | `DEBUG` reads from `FLASK_DEBUG` env var, defaults `false`; hardcoded `True` removed | One-liner replacement in `config.py` line 12 |
| SEC-05 | Email + password validated before DB/bcrypt; email format + min length enforced | Phase 1 already ships `EmailStr` + 8-char min. SEC-05 adds password complexity (digit + uppercase) |
| SEC-06 | `@auth0/auth0-react` + `Auth0Provider` wrapper removed from frontend | 2-file change: `main.tsx` + `package.json`; grep confirms no `useAuth0` callers |
| SEC-07 | Camera and SSE endpoints require `@login_required`; `_session_id()` → `str(current_user.id)` | `camera.py` has explicit seam comment; 4 routes need decorator + 1 helper change |
| SEC-08 | Frontend protected route guard redirects unauthed users from `/dashboard`, `/profile`, `/workouttracker` to `/login` | `RequireAuth` component wrapping 3 routes in `App.tsx`; calls `/api/auth/check_auth` |
</phase_requirements>

---

## Summary

Phase 2 is a configuration-and-wiring phase — no new libraries need to be installed, no schemas need
to be redesigned from scratch, and no architectural decisions remain open. Phase 1 already delivered
the pydantic schema infrastructure, the `ValidationError → 422` handler, and the `CameraService`
registry that makes per-user session IDs possible. Phase 2's eight requirements decompose cleanly
into three buckets:

**Bucket A — Flask boot-time hardening (config.py + __init__.py):** SEC-01 (CORS origins), SEC-02
(cookie flags), SEC-03 (SECRET_KEY assertion), SEC-04 (DEBUG env). All four are changes to
`backend/config.py` and the single `CORS(app, ...)` call in `backend/app/__init__.py`. Together
these constitute ~15 lines of code total.

**Bucket B — Route gating + schema extension (backend only):** SEC-05 (password complexity
validators), SEC-07 (`@login_required` on camera/SSE endpoints + `_session_id()` swap). The only
careful part is SEC-07: adding `@login_required` to streaming endpoints requires changing
`login_manager.login_view` to return JSON 401 for API routes instead of redirecting to the HTML
login page.

**Bucket C — Frontend cleanup + route guard (frontend only):** SEC-06 (remove Auth0 SDK),
SEC-08 (protected route guard). SEC-06 is 2-file removal. SEC-08 requires a small
`RequireAuth` component that calls `/api/auth/check_auth` and either renders children or
redirects to `/login`.

The three buckets have no dependencies on each other and can be planned as separate commits or
sub-plans. The only strict ordering constraint: SEC-07 must not land before the
`login_manager.unauthorized_handler` change (also SEC-07) — otherwise `@login_required` on the
streaming routes will return an HTML redirect, which the browser cannot follow while consuming
an MJPEG or SSE stream.

**Primary recommendation:** Execute in wave order A → B → C; each wave is independently testable
via `pytest` (A and B) and `vitest` / curl (C). No new pip or npm packages required.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| CORS origin restriction | API / Backend | — | Flask-CORS `origins=` list is a server-side enforcement; browser's CORS checks are advisory |
| Session cookie flags | API / Backend | — | Set on `Flask.config`; the Flask session machinery writes them; client has no say |
| SECRET_KEY assertion | API / Backend | — | Config-time boot check; nothing client-side |
| DEBUG env toggle | API / Backend | — | `app.config['DEBUG']` controls Werkzeug; gunicorn ignores it once running |
| Auth input validation (SEC-05) | API / Backend | — | Pydantic schema at blueprint boundary; DB/bcrypt never reached on invalid input |
| Auth0 SDK removal | Frontend Server (SPA) | — | Dead import in `main.tsx`; no backend impact |
| Protected route guard | Browser / Client | API / Backend | Frontend renders guard; backend `/api/auth/check_auth` is the truth source |
| @login_required on streams | API / Backend | — | Flask-Login enforces at request start, before first byte of MJPEG/SSE |

---

## Standard Stack

### Core (already installed — no new packages needed)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| flask-cors | 3.0.10 (env.yml) | CORS origin restriction | Already installed; `origins=` param handles SEC-01 |
| pydantic | 2.11.x | Schema validation (SEC-05 extension) | Already installed; add `field_validator` rules |
| flask-login | (env.yml dependency) | `@login_required`, `login_manager` | Already installed; powers SEC-07 |
| flask | 3.1.0 | `SESSION_COOKIE_*` config keys | Native Flask config for SEC-02 |

[ASSUMED] flask-cors 3.0.10 supports the `origins=` parameter with a list. This is the documented
API. The SUMMARY.md recommends upgrading to `6.0.2` for Phase 3 — Phase 2 can use the installed
version since the `origins=` interface is stable across 3.x and 6.x.

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `RequireAuth` wrapper component | React Router 7 route `loader` | Loaders are cleaner in data-router mode but `App.tsx` uses `<Routes>` (classic mode), not `createBrowserRouter`. Wrapper component is the idiomatic pattern for classic `<Routes>` mode and matches the existing codebase style. |
| `assert SECRET_KEY` in Config class body | Raise in `create_app()` | Class body assertion fires on import, which is earlier and simpler. Raises `AssertionError` with clear message. `create_app()` placement is also valid but adds indirection. |
| `SESSION_COOKIE_SECURE = os.getenv('FLASK_ENV') == 'production'` | `os.getenv('SESSION_COOKIE_SECURE', 'false').lower() == 'true'` | Either works. Tying to `FLASK_ENV=production` is idiomatic for Flask; explicit boolean env var is more explicit. Research recommends `FLASK_ENV` approach since Phase 3 already introduces `ENV=production` semantics. |

### Installation

No new packages. Phase 2 is config + code changes only.

---

## Package Legitimacy Audit

No new packages installed in Phase 2. N/A.

---

## Architecture Patterns

### System Architecture Diagram

```
Browser (Vite :5173)
   |-- /api/* (proxy) ──────────────────────────────────────┐
   |-- /login, /dashboard, etc. (SPA routes)                |
   |     |                                                   |
   |  RequireAuth component                                  |
   |     |── check_auth call ──> GET /api/auth/check_auth   |
   |     |   authenticated? ──> render children             |
   |     |   not authed?    ──> <Navigate to="/login">      |
   |                                                         |
Flask app (create_app)                                       |
   |                                                         |
   CORS(app, origins=[CORS_ORIGINS list])  ◄────────────────┘
   SESSION_COOKIE_HTTPONLY = True
   SESSION_COOKIE_SAMESITE = 'Lax'
   SESSION_COOKIE_SECURE  = True (if FLASK_ENV=production)
   SECRET_KEY = os.getenv(...)  [assert not None at Config class body]
   DEBUG = os.getenv('FLASK_DEBUG', 'false') == 'true'
   |
   login_manager.unauthorized_handler  ─> JSON 401 (not HTML redirect)
   |
   /api/video_feed            [@login_required]
   /api/exercise_data_stream  [@login_required]
   /api/send_string           [@login_required]
   /api/stop_camera           [@login_required]
   |
   _session_id() -> str(current_user.id)   [SEC-07]
```

### Recommended Project Structure

No structural changes from Phase 1. All modifications are in-place:

```
backend/
├── config.py              # SEC-03, SEC-04, SEC-02 config keys added
├── app/
│   ├── __init__.py        # SEC-01 CORS origins; SEC-07 unauthorized_handler
│   ├── blueprints/
│   │   └── camera.py      # SEC-07: @login_required + _session_id() swap
│   └── schemas/
│       └── auth.py        # SEC-05: password complexity validators

frontend/
├── src/
│   ├── main.tsx           # SEC-06: remove Auth0Provider + import
│   ├── App.tsx            # SEC-08: wrap 3 routes in RequireAuth
│   └── components/
│       └── RequireAuth.tsx # SEC-08: new protected route guard component
├── package.json           # SEC-06: remove @auth0/auth0-react dependency
```

### Pattern 1: Flask Config — all SEC-02/03/04 changes in Config class

**What:** All session security, SECRET_KEY, and DEBUG settings live in the `Config` class in
`config.py`. The assertion fires at class-body evaluation time (import time), making it truly
fail-fast — the app never gets to `create_app()` if the key is missing.

**When to use:** Always. Boot-time assertions belong at the earliest possible point.

```python
# backend/config.py  — full replacement of current content
import os
from dotenv import load_dotenv
from app.config_keys import MOVENET_MODEL_DEFAULT

load_dotenv()


class Config:
    # SEC-03: fail-fast on missing SECRET_KEY
    SECRET_KEY = os.getenv('SECRET_KEY')
    assert SECRET_KEY, (
        "SECRET_KEY environment variable is not set. "
        "Generate one with: python -c \"import secrets; print(secrets.token_hex(32))\""
    )

    # SEC-04: DEBUG from env, default false
    DEBUG = os.getenv('FLASK_DEBUG', 'false').lower() == 'true'

    MONGO_URI = os.getenv('MONGO_URI')
    MOVENET_MODEL_PATH = os.getenv('MOVENET_MODEL_PATH', MOVENET_MODEL_DEFAULT)

    # SEC-02: session cookie hardening
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = 'Lax'
    SESSION_COOKIE_SECURE = os.getenv('FLASK_ENV') == 'production'
    # Source: [ASSUMED] Flask docs — SESSION_COOKIE_* are standard Flask config keys
```

**AssertionError message:** Gives the developer the exact command to generate a valid key. This is
the most actionable error message for this scenario. [ASSUMED — no specific Flask docs convention
for assertion messages, but this pattern is widely used.]

### Pattern 2: CORS origin list from env (SEC-01)

**What:** Replace `CORS(app, supports_credentials=True)` with an origins-restricted call.
Origins come from `CORS_ORIGINS` env var (comma-separated) with `http://localhost:5173` as the
hardcoded dev default.

**When to use:** At `CORS(...)` call in `create_app()`, right after blueprint registration.

```python
# backend/app/__init__.py  — replace line 81
# SEC-01: restrict CORS to known origins
_raw_origins = os.getenv('CORS_ORIGINS', 'http://localhost:5173')
_cors_origins = [o.strip() for o in _raw_origins.split(',') if o.strip()]
CORS(app, origins=_cors_origins, supports_credentials=True)
```

**Dev default:** `http://localhost:5173` (the Vite server). This is the only origin needed in
local dev since the Vite proxy (`/api` → `http://127.0.0.1:5000`) means the browser only sees
one origin.

**Phase 3 (Docker/nginx) implication:** When nginx proxies `/api/*` to the Flask container,
all requests originate from the same host/port as the frontend. CORS is only needed for the
development scenario where Vite runs on :5173 and Flask on :5000 directly. In Docker production,
`CORS_ORIGINS` can be set to the actual production domain. [ASSUMED — based on standard
nginx reverse-proxy behavior; will be confirmed when Phase 3 nginx config is written.]

### Pattern 3: login_manager.unauthorized_handler for API 401 (SEC-07)

**What:** Flask-Login's default behavior when `@login_required` is denied is to redirect to
`login_manager.login_view`. For an API endpoint, that returns a 302 redirect to
`/auth/login` — which a browser following an MJPEG stream or SSE connection cannot handle.
The correct behavior for JSON/streaming API endpoints is HTTP 401 with a JSON body.

**The critical fix:** Replace `login_manager.login_view = 'auth.login'` with an
`@login_manager.unauthorized_handler` that returns JSON 401. The `login_view` assignment on
line 74 of `__init__.py` must be removed (or kept for non-API blueprints — but since all
routes are under `/api/*`, removing it is cleaner).

```python
# backend/app/__init__.py  — replace lines 74-75
# SEC-07: API routes must return JSON 401, not HTML redirect
@login_manager.unauthorized_handler
def _unauthorized():
    from flask import jsonify
    return jsonify(error='Authentication required'), 401
```

**Why not keep login_view?** `login_manager.login_view` is a fallback for non-API Flask apps
that render HTML login pages. Since every route in this app is under `/api/*` and the frontend
handles the login UI independently, the redirect behavior is never correct. Removing `login_view`
and registering `unauthorized_handler` is cleaner than keeping both.

**SSE/MJPEG streaming behavior with @login_required:** `@login_required` runs the auth check
at request dispatch time — before the generator is invoked. If the session cookie is absent or
invalid, the handler returns 401 immediately, never entering the generator. The stream does not
start. This is the correct behavior. [ASSUMED — based on Flask-Login source behavior; the
decorator checks `current_user.is_authenticated` before calling the wrapped function.]

**Mid-stream session expiry:** If a user's session expires *after* the MJPEG/SSE stream has
started, the generator continues running because `@login_required` only fires at request start.
The stream keeps yielding until the client disconnects. This is acceptable behavior for this
app — session expiry during an active workout does not cut the live feed, it only prevents
re-connecting. [ASSUMED — acceptable UX tradeoff, no alternative without per-frame auth checks.]

### Pattern 4: _session_id() swap (SEC-07)

**What:** `_session_id()` in `camera.py` currently returns the literal `'default'`. After
`@login_required` is added to the streaming routes, `current_user` is guaranteed to be
authenticated, so it is safe to call `str(current_user.id)`.

```python
# backend/app/blueprints/camera.py  — replace the _session_id() helper
from flask_login import current_user

def _session_id() -> str:
    return str(current_user.id)
```

**Test impact:** Existing `test_camera_service.py` tests monkeypatch `CameraService.start_session`
and do not inspect the session_id string — they will still pass. The `test_camera_blueprint.py`
tests (the 7 integration tests that hang in the current conda env) use a logged-in test client
and would pass `_session_id()` a real user ID — this is consistent with the new behavior.

**`/api/send_string`, `/api/stop_camera` also need @login_required:** These two endpoints also
call `_session_id()`. Adding `@login_required` to all four camera routes is necessary for
consistency — otherwise a user could start a camera session without auth (via `send_string`)
and only the stream endpoints would block.

### Pattern 5: SEC-05 password complexity extension

**What:** The existing `RegisterRequest` schema in `backend/app/schemas/auth.py` has:
- `EmailStr` (email format check via `email-validator`)
- `password_min_length` validator: 8 chars minimum

SEC-05 adds two more validators. Research judgment: add digit and uppercase requirements to
match a reasonable minimum security bar for a workout app with real user data.

```python
# backend/app/schemas/auth.py  — add two field_validator methods to RegisterRequest

@field_validator('password')
@classmethod
def password_has_digit(cls, v: str) -> str:
    if not any(c.isdigit() for c in v):
        raise ValueError('Password must contain at least one digit')
    return v

@field_validator('password')
@classmethod
def password_has_uppercase(cls, v: str) -> str:
    if not any(c.isupper() for c in v):
        raise ValueError('Password must contain at least one uppercase letter')
    return v
```

**Note on pydantic v2 chaining:** In pydantic v2, multiple `@field_validator` decorators for
the same field run in definition order. The existing `password_min_length` runs first (it
rejects empty strings, None would have failed at the `str` type annotation). The two new
validators run after. [ASSUMED — pydantic v2 field_validator execution order behavior; should
be confirmed against pydantic docs if validator ordering matters for error messages.]

**LoginRequest:** `LoginRequest` should NOT get complexity validators — users with old
passwords that predate the policy must still be able to log in. Only `RegisterRequest` gets the
complexity rules.

### Pattern 6: Auth0 removal (SEC-06)

**What:** Two-file change. `main.tsx` removes the `Auth0Provider` wrapper and the import.
`package.json` drops `@auth0/auth0-react`. No other files reference Auth0 — confirmed by grep:

```bash
grep -rn "useAuth0\|auth0" frontend/src/ --include="*.tsx" --include="*.ts"
# Returns: only main.tsx:2 (import) and main.tsx:11 (domain string)
# Zero hits in any component file
```

**After change, `main.tsx` becomes:**

```tsx
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App.tsx";

createRoot(document.getElementById("root") as HTMLElement).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>
);
```

**`package.json` change:** Remove `"@auth0/auth0-react": "^2.3.0"` from `dependencies`, then
run `npm install` to update `package-lock.json`.

### Pattern 7: RequireAuth protected route guard (SEC-08)

**What:** A `RequireAuth` wrapper component that:
1. Calls `GET /api/auth/check_auth` on mount
2. Shows a loading state while the request is in flight
3. If `authenticated === true`, renders children
4. If `authenticated === false`, redirects to `/login` (with `state: { from: location }` so
   post-login redirect can return the user to where they came from)

**React Router 7 pattern for classic `<Routes>` mode:**

```tsx
// frontend/src/components/RequireAuth.tsx
import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";

type AuthState = 'loading' | 'authenticated' | 'unauthenticated';

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>('loading');
  const location = useLocation();

  useEffect(() => {
    fetch('/api/auth/check_auth', { credentials: 'include' })
      .then(r => r.json())
      .then((data: { authenticated: boolean }) => {
        setAuthState(data.authenticated ? 'authenticated' : 'unauthenticated');
      })
      .catch(() => setAuthState('unauthenticated'));
  }, []);

  if (authState === 'loading') return null;  // or a spinner
  if (authState === 'unauthenticated') {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return <>{children}</>;
}
```

**`App.tsx` route table change:**

```tsx
// Wrap the three protected routes
<Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
<Route path="/workouttracker" element={<RequireAuth><WorkoutLogger /></RequireAuth>} />
<Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
```

**Why not React Router 7 `loader` pattern?** The current `App.tsx` uses `<BrowserRouter>` +
`<Routes>` (the "traditional" React Router mode). The `loader` API belongs to
`createBrowserRouter` (the "data router" mode introduced in React Router 6.4). Mixing them
requires refactoring the router setup, which is out of scope for Phase 2. The `RequireAuth`
wrapper component is idiomatic for the existing `<Routes>` setup. [ASSUMED — React Router 7
docs confirm both patterns exist; loader approach requires data-router setup.]

**`check_auth` endpoint already exists:** `GET /api/auth/check_auth` in `auth.py` returns
`{"authenticated": true, "user": {...}}` or `{"authenticated": false}` with HTTP 200 in
both cases. The frontend guard reads the `authenticated` boolean field. No backend changes
needed for SEC-08 beyond what SEC-07 already does.

**Loading state UX:** Returning `null` during the loading check means protected pages do not
flash any content before the redirect. This is the correct behavior. A spinner or skeleton
can be substituted if desired, but `null` satisfies the success criterion.

### Anti-Patterns to Avoid

- **`SESSION_COOKIE_SAMESITE = 'Strict'`** — Breaks session cookie delivery when the Vite dev
  proxy makes requests that the browser treats as cross-origin (different port). Always use
  `'Lax'`. See PITFALLS.md Pitfall 10 for the full analysis.

- **Keeping `login_manager.login_view = 'auth.login'` alongside `unauthorized_handler`** —
  Flask-Login uses `login_view` only if no `unauthorized_handler` is registered. Once the
  handler is registered, `login_view` is ignored. Remove it to avoid confusion.

- **Adding complexity validators to `LoginRequest`** — Only `RegisterRequest` enforces
  complexity. Users who registered before the policy must still log in.

- **`assert SECRET_KEY` inside `create_app()`** — The assertion in `Config` class body fires
  at import time, which is earlier and more explicit. If placed in `create_app()`, a test that
  imports `Config` but does not call `create_app()` would not trigger the check.

- **`SESSION_COOKIE_SECURE = True` in dev (HTTP)** — Chrome and Firefox silently drop cookies
  with `Secure` flag over HTTP. The session cookie disappears, all subsequent API calls return
  401, and the developer sees no error. Always gate on `FLASK_ENV=production`.

- **Removing `credentials: 'include'` from fetch calls** — `AuthForm.tsx` already sends
  `credentials: 'include'` on login/register requests. This is correct and must be preserved.
  The `RequireAuth` check_auth call also needs `credentials: 'include'` for the session cookie
  to be sent.

- **Forgetting `replace` on the `<Navigate>` redirect** — Without `replace`, the browser push
  adds the protected page to the history stack before redirecting to login. Pressing Back from
  the login page sends the user back to the protected page, which immediately redirects again
  (infinite loop in UX). Always use `<Navigate to="/login" ... replace />`.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| CORS enforcement | Manual `Access-Control-Allow-Origin` response header logic | `flask-cors` `CORS(app, origins=[...])` | Handles preflight OPTIONS, credentials, and vary headers correctly; hand-rolled misses preflight |
| Session cookie signing | Custom signing code | Flask's built-in `SESSION_COOKIE_*` config keys | Flask uses `itsdangerous` for signing; the `SECRET_KEY` is already wired |
| Auth state in browser | Local storage / in-memory JS state | Session cookie + `/api/auth/check_auth` | Server is the source of truth; client state can desync on tab restore |
| Password hashing | Custom hash function | `flask-bcrypt` (already wired) | bcrypt handles salting, work factor, timing-safe comparison |

---

## Common Pitfalls

### Pitfall 1: SameSite=Lax vs SameSite=Strict — Use Lax Always

**What goes wrong:** Setting `SESSION_COOKIE_SAMESITE = 'Strict'` causes the session cookie
to not be sent on any request where the referring page is a different origin. During Vite dev,
`localhost:5173` → `localhost:5000` is treated as cross-site (different port = different origin
by cookie spec). Login succeeds but every subsequent API call returns 401.

**Why it happens:** Developers conflate "more restrictive = more secure." `Strict` is only
appropriate when the entire application runs on one origin with no cross-origin flows at all.
The Vite dev proxy eliminates the cross-origin issue at the browser level, but only for requests
proxied through Vite. Direct `fetch()` calls in the app already use the proxied path (confirmed
in `Data.tsx` and `AuthForm.tsx`), so `Lax` works fine.

**How to avoid:** Set `SESSION_COOKIE_SAMESITE = 'Lax'`. Do not change to `Strict` even in
production — the SameSite choice does not affect CSRF protection when the app uses origin-
restricted CORS (SEC-01 provides the CSRF protection for state-changing endpoints).

**Warning signs:** Login returns 200, but `GET /api/auth/check_auth` immediately returns
`{"authenticated": false}`.

### Pitfall 2: SESSION_COOKIE_SECURE=True Over HTTP Silently Drops the Cookie

**What goes wrong:** If `SESSION_COOKIE_SECURE = True` is set and the dev server runs on
`http://localhost:5000` (no TLS), browsers silently discard the cookie on the response.
Login appears to succeed (200 from `/api/auth/login`) but the session cookie is never stored
in the browser. All subsequent requests are unauthenticated.

**How to avoid:** Gate the flag: `SESSION_COOKIE_SECURE = os.getenv('FLASK_ENV') == 'production'`.
Default is `False` for local HTTP dev. Only set `FLASK_ENV=production` in the production
Docker container (Phase 3).

**Warning signs:** Login 200 but DevTools Application → Cookies shows no `session` cookie
after login.

### Pitfall 3: @login_required on API Routes Returns 302 HTML Redirect

**What goes wrong:** `login_manager.login_view = 'auth.login'` is set (line 74 of `__init__.py`).
When an unauthenticated request hits a `@login_required` route, Flask-Login returns a 302
redirect to `/auth/login` (the login view URL). The browser follows this redirect. For a JSON
API client, this is useless. For an MJPEG or SSE stream, it is fatal — the browser tries to
navigate to an HTML login page mid-stream.

**How to avoid:** Replace `login_manager.login_view = 'auth.login'` with an
`@login_manager.unauthorized_handler` that returns `jsonify(error='Authentication required'), 401`.
This applies to all routes in the app (all are API routes). Remove the `login_view` assignment.

**Warning signs:** `curl -i http://localhost:5000/api/video_feed` (without cookies) returns
`HTTP/1.1 302 FOUND` instead of `HTTP/1.1 401 UNAUTHORIZED`.

### Pitfall 4: @login_required on send_string Breaks the Existing Test Pattern

**What goes wrong:** `test_camera_blueprint.py` calls `POST /api/send_string` without a logged-in
session. After SEC-07 adds `@login_required`, these calls return 401 instead of the expected
200/422. The test will fail.

**How to avoid:** The test fixture must log in a user before exercising the camera endpoints.
Use the existing `client` fixture + a login call in the test setup, or add a `logged_in_client`
fixture to `conftest.py` that registers and logs in a test user.

The `test_camera_blueprint.py` tests are currently integration-test-blocked (the `app` fixture
hangs in the current conda env per the Phase 1 VERIFICATION.md). If they are unblocked in
Phase 2, they will need to be updated to include auth. Flag this as a "update tests when
unblocked" note in the plan.

### Pitfall 5: `RequireAuth` fetch without `credentials: 'include'` Returns Unauthenticated

**What goes wrong:** The `RequireAuth` component calls `fetch('/api/auth/check_auth')` without
`credentials: 'include'`. The session cookie is not sent. The endpoint returns
`{"authenticated": false}` for every user, even logged-in ones. Every protected route
redirects to `/login` in an infinite loop.

**How to avoid:** Always include `credentials: 'include'` in the `check_auth` fetch:

```typescript
fetch('/api/auth/check_auth', { credentials: 'include' })
```

This is already the pattern in `AuthForm.tsx` (line 27: `credentials: "include"`). SEC-08
must match this pattern.

### Pitfall 6: Password Complexity Validators — Field Order and Error Aggregation in Pydantic v2

**What goes wrong:** In pydantic v2, multiple `@field_validator` decorators on the same field
fire in definition order. If `password_min_length` raises `ValueError`, the digit and uppercase
validators do NOT run (pydantic v2 stops at first error per field by default). This means a
short password without a digit gets only one error ("must be at least 8 characters") instead of
all three errors.

**Why this is acceptable:** For a login-form UX, returning the first validation error is
standard behavior. The user fixes one issue at a time. All three rules appear in the API docs
and can be communicated in the UI up front.

**Warning signs:** Registering with `password="abc"` returns only `"Password must be at least
8 characters"` (not digit/uppercase errors). This is correct pydantic v2 behavior, not a bug.

---

## Code Examples

### SEC-01: Restricted CORS

```python
# backend/app/__init__.py — replace the single CORS(app, ...) call on line 81

import os
# ...
_raw_origins = os.getenv('CORS_ORIGINS', 'http://localhost:5173')
_cors_origins = [o.strip() for o in _raw_origins.split(',') if o.strip()]
CORS(app, origins=_cors_origins, supports_credentials=True)

# Verification: curl -i -H "Origin: http://evil.com" http://localhost:5000/api/ping
# Expected: no Access-Control-Allow-Origin header in response
```

### SEC-02 + SEC-03 + SEC-04: Full config.py replacement

```python
# backend/config.py — complete file
import os
from dotenv import load_dotenv
from app.config_keys import MOVENET_MODEL_DEFAULT

load_dotenv()


class Config:
    SECRET_KEY = os.getenv('SECRET_KEY')
    assert SECRET_KEY, (
        "SECRET_KEY environment variable is not set. "
        "Generate one with: python -c \"import secrets; print(secrets.token_hex(32))\""
    )

    DEBUG = os.getenv('FLASK_DEBUG', 'false').lower() == 'true'
    MONGO_URI = os.getenv('MONGO_URI')
    MOVENET_MODEL_PATH = os.getenv('MOVENET_MODEL_PATH', MOVENET_MODEL_DEFAULT)

    # SEC-02: session cookie hardening
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = 'Lax'
    SESSION_COOKIE_SECURE = os.getenv('FLASK_ENV') == 'production'
```

### SEC-07: camera.py with @login_required and _session_id swap

```python
# backend/app/blueprints/camera.py — diff summary
# 1. Add import:
from flask_login import current_user, login_required

# 2. Replace _session_id():
def _session_id() -> str:
    return str(current_user.id)

# 3. Add @login_required to four routes:
@camera_bp.get('/api/video_feed')
@login_required
def video_feed(): ...

@camera_bp.get('/api/stop_camera')
@login_required
def stop_camera(): ...

@camera_bp.post('/api/send_string')
@login_required
def send_string(): ...

@camera_bp.get('/api/exercise_data_stream')
@login_required
def exercise_data_stream(): ...
```

### SEC-07: unauthorized_handler in __init__.py

```python
# backend/app/__init__.py — replace lines 74-75

# REMOVE: login_manager.login_view = 'auth.login'

# ADD:
@login_manager.unauthorized_handler
def _unauthorized_api():
    from flask import jsonify
    return jsonify(error='Authentication required'), 401
```

### SEC-05: Extended RegisterRequest

```python
# backend/app/schemas/auth.py — add to RegisterRequest class

@field_validator('password')
@classmethod
def password_has_digit(cls, v: str) -> str:
    if not any(c.isdigit() for c in v):
        raise ValueError('Password must contain at least one digit')
    return v

@field_validator('password')
@classmethod
def password_has_uppercase(cls, v: str) -> str:
    if not any(c.isupper() for c in v):
        raise ValueError('Password must contain at least one uppercase letter')
    return v
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `CORS(app, supports_credentials=True)` (wildcard) | `CORS(app, origins=[...], supports_credentials=True)` | Phase 2 SEC-01 | Evil.com can no longer make credentialed requests |
| `SECRET_KEY = os.getenv('SECRET_KEY')` (silent None) | + `assert SECRET_KEY, "..."` | Phase 2 SEC-03 | App crashes at import time if key missing |
| `DEBUG = True` (hardcoded) | `DEBUG = os.getenv('FLASK_DEBUG', 'false')...` | Phase 2 SEC-04 | No more interactive debugger in production |
| Session cookies with no flags | `HTTPOnly=True, SameSite=Lax, Secure=env-gated` | Phase 2 SEC-02 | XSS cannot steal session cookie |
| `login_manager.login_view = 'auth.login'` (HTML redirect) | `@login_manager.unauthorized_handler` returning JSON 401 | Phase 2 SEC-07 | API clients get 401, not 302 |
| Camera endpoints unauthenticated | `@login_required` + per-user session IDs | Phase 2 SEC-07 | Anonymous webcam access impossible |
| Auth0 SDK dead code in frontend | Removed entirely | Phase 2 SEC-06 | Bundle is smaller; auth model is unambiguous |
| All routes in `<Routes>` public | `RequireAuth` wraps 3 protected routes | Phase 2 SEC-08 | Unauthenticated user redirected to /login, not a 401 broken state |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `flask-cors` 3.0.10's `CORS(app, origins=[list], supports_credentials=True)` is the correct API call | Standard Stack + Pattern 2 | If `origins=` param behaves differently in 3.x vs the described behavior, CORS may not restrict correctly — verify with `curl -H "Origin: http://evil.com"` test |
| A2 | `@login_required` checks auth at request dispatch time, before the generator body is entered for streaming responses | Patterns 3, Common Pitfalls | If Flask-Login defers the check, the 401 for unauthenticated access to streaming endpoints may not work correctly |
| A3 | `login_manager.unauthorized_handler` completely supersedes `login_manager.login_view` — both can coexist but handler takes priority | Pattern 3 | If they interact unexpectedly, some routes may still get redirects — verify with curl test |
| A4 | Pydantic v2 multiple `@field_validator` decorators on the same field run in definition order and stop at first error | Pattern 5, Pitfall 6 | If order differs, the error messages for weak passwords may be out of order |
| A5 | `SESSION_COOKIE_SECURE = True` is safely silently dropped by the browser for HTTP dev (no errors, just no cookie) | Pattern 1, Pitfall 2 | If a browser error or exception occurs, it could cause unexpected behavior — use the env gate |
| A6 | React Router 7 `<Navigate replace>` in the `RequireAuth` component prevents history stack pollution | Pattern 7, Anti-patterns | If `replace` is not supported or behaves differently in RRv7, Back button loop UX issue |
| A7 | SEC-07's mid-stream session expiry behavior (stream continues after expiry) is acceptable | Pattern 3 | User preference could differ; acceptable for Phase 2 but note for UX review |

---

## Open Questions (RESOLVED)

All questions below were resolved before Phase 2 execution.

1. **SEC-05 complexity level** — **RESOLVED.**
   - Resolution: SEC-05 has two distinct clauses in REQUIREMENTS.md — (a) "validate that email
     and password are non-empty strings" applies to BOTH `/register` and `/login`; (b) "email
     format and minimum password length enforced" is already shipped by REF-06 on `RegisterRequest`.
     For (a), `LoginRequest` must reject the empty string (`password: ''`) but NOT enforce length
     or complexity — legacy short/simple passwords must still authenticate. As the "extension"
     of REF-06, `RegisterRequest` gains digit + uppercase validators (the more conservative
     security choice). The planner implements both: digit + uppercase on `RegisterRequest`,
     a single `password_not_empty` on `LoginRequest`. Two regression-guard tests cement the
     contract: `test_login_accepts_weak_password` (`'abc'` passes), `test_login_rejects_empty_password`
     (`''` raises).

2. **CORS_ORIGINS env var scope for Phase 3** — **RESOLVED.**
   - Resolution: Phase 2 introduces `CORS_ORIGINS` as a comma-separated env var with
     `http://localhost:5173` as the default. Phase 3 (Docker + nginx) will resolve whether
     to keep it (Flask served behind nginx but CORS still on for safety) or disable it
     (same-origin reverse proxy makes CORS unnecessary). This is documented in Phase 3's
     `.env.example` task. Phase 2 ships it on regardless — defense in depth.

---

## Environment Availability

Step 2.6: All Phase 2 changes are code/config edits to existing files. No new external tools,
runtimes, databases, or CLI utilities are required. `npm install` will need to run after removing
`@auth0/auth0-react` from `package.json` (SEC-06) — this is a standard `npm` operation, always
available.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| npm | SEC-06 package removal | ✓ (frontend already uses it) | — | — |
| Python / conda env | Backend changes | ✓ | 3.10 | — |

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Backend framework | pytest (already installed; 33/33 passing in Phase 1) |
| Frontend framework | vitest (already installed; 6/6 passing in Phase 1) |
| Backend config file | `backend/tests/conftest.py` (existing) |
| Backend quick run | `cd backend && pytest tests/test_config.py tests/test_auth_service.py tests/test_camera_service.py -x -q` |
| Backend full suite | `cd backend && pytest tests/ -x -q` |
| Frontend quick run | `cd frontend && npx vitest run` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SEC-01 | `CORS(app, origins=[...])` — evil.com gets no CORS header | unit (config assertion) + smoke (curl) | `pytest tests/test_security_config.py::test_cors_origins_restricted -x` | ❌ Wave 0 |
| SEC-02 | `SESSION_COOKIE_HTTPONLY=True`, `SAMESITE=Lax`, `SECURE` gated | unit (app.config assertion) | `pytest tests/test_security_config.py::test_cookie_flags -x` | ❌ Wave 0 |
| SEC-03 | Flask boot with `SECRET_KEY` unset raises `AssertionError` | unit (import-time) | `pytest tests/test_security_config.py::test_secret_key_required -x` | ❌ Wave 0 |
| SEC-04 | `app.config['DEBUG']` is `False` when `FLASK_DEBUG` unset | unit (config assertion) | `pytest tests/test_security_config.py::test_debug_defaults_false -x` | ❌ Wave 0 |
| SEC-05 | Register with weak password (no digit) → 422 | unit (pydantic schema) | `pytest tests/test_auth_schema.py::test_password_complexity -x` | ❌ Wave 0 |
| SEC-06 | `@auth0/auth0-react` absent from package.json | static (grep / tsc) | `grep -c "auth0" frontend/package.json` should return 0 | n/a (grep) |
| SEC-07 | `GET /api/video_feed` unauthenticated → 401 | integration (requires `app` fixture) | `pytest tests/test_camera_blueprint.py::test_video_feed_requires_auth -x` | ❌ Wave 0 |
| SEC-08 | Unauthenticated navigation to `/dashboard` redirects to `/login` | frontend unit (vitest) | `cd frontend && npx vitest run src/components/__tests__/RequireAuth.test.tsx` | ❌ Wave 0 |

### Sampling Rate

- **Per task commit:** `pytest tests/test_security_config.py -x -q && npx vitest run`
- **Per wave merge:** `pytest tests/ -x -q && npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps

- [ ] `backend/tests/test_security_config.py` — covers SEC-01/02/03/04 via `app.config` assertions
- [ ] `backend/tests/test_auth_schema.py` — covers SEC-05 password complexity (pydantic unit tests, no app fixture needed)
- [ ] `backend/tests/test_camera_blueprint.py` — needs `test_video_feed_requires_auth` added; existing 7 tests need login setup (SEC-07 changes the precondition)
- [ ] `frontend/src/components/__tests__/RequireAuth.test.tsx` — covers SEC-08 redirect behavior (vitest + Testing Library)

**Note on the app-fixture hang:** Phase 1 VERIFICATION.md documents that `create_app()` hangs at
100% CPU in the current conda env (TF init + Mongo TLS handshake interplay). The `test_security_config.py`
tests can be written to avoid the app fixture entirely by:
1. Importing `Config` directly and asserting `Config.SESSION_COOKIE_HTTPONLY is True`
2. Testing `SECRET_KEY` assertion by monkeypatching `os.environ` to remove the key and
   reimporting `config.Config` — this requires `importlib.reload(config)` pattern.

Tests that do require the `app` fixture (SEC-07 camera blueprint tests) will be marked with
`pytest.mark.requires_app` and documented as "may be skipped in env without Mongo."

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Flask-Login (existing); SEC-07 adds @login_required to streaming routes |
| V3 Session Management | yes | `SESSION_COOKIE_HTTPONLY`, `SameSite=Lax`, `Secure` (SEC-02) |
| V4 Access Control | yes | `@login_required` on camera/SSE endpoints (SEC-07); `RequireAuth` frontend guard (SEC-08) |
| V5 Input Validation | yes | pydantic `RegisterRequest` + `LoginRequest` with complexity validators (SEC-05) |
| V6 Cryptography | no (existing) | bcrypt already handles password hashing; `SECRET_KEY` assertion (SEC-03) ensures session signing key exists |

### Known Threat Patterns for Flask + Session Cookie Auth

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| CSRF (credentialed cross-origin request) | Tampering | Origin-restricted CORS (SEC-01) prevents cross-origin POST; `SameSite=Lax` adds second layer |
| XSS → session cookie theft | Information Disclosure | `HttpOnly` flag (SEC-02) blocks `document.cookie` access |
| Session fixation (missing `SECRET_KEY`) | Elevation of Privilege | `assert SECRET_KEY` (SEC-03) ensures signed cookies are never None-keyed |
| Unauthenticated webcam access | Information Disclosure | `@login_required` on `/api/video_feed` and SSE stream (SEC-07) |
| Auth bypass via MITM (HTTP) | Spoofing | `Secure` flag in production (SEC-02); Phase 3 nginx adds HTTPS |
| Credential stuffing via no validation | Tampering | Password complexity + email format validation (SEC-05) reduces trivially weak passwords |

---

## Sources

### Primary (HIGH confidence)

- Codebase direct read: `backend/config.py`, `backend/app/__init__.py`, `backend/app/blueprints/camera.py`, `backend/app/schemas/auth.py`, `backend/app/extensions.py`, `frontend/src/main.tsx`, `frontend/src/App.tsx`, `frontend/package.json`, `frontend/vite.config.ts`
- `.planning/research/PITFALLS.md` — Pitfalls 9 and 10 directly address Phase 2 concerns (pydantic ValidationError handling, SameSite=Lax vs Strict)
- `.planning/phases/01-backend-refactor/01-VERIFICATION.md` — Phase 1 completion evidence; seam audit confirming Phase 2 starting state
- `.planning/phases/01-backend-refactor/01-03-SUMMARY.md` — pydantic schema structure and auth blueprint line-count budget

### Secondary (MEDIUM confidence)

- `.planning/research/SUMMARY.md` and `.planning/codebase/CONCERNS.md` — confirm security issue catalog and recommended fixes
- Standard Flask documentation patterns for `SESSION_COOKIE_*` config keys [ASSUMED — not verified against Context7 in this session; these are well-known Flask config variables]
- React Router 7 `<Navigate replace>` pattern for classic `<Routes>` mode [ASSUMED — verified pattern from React Router docs as of training data]

### Tertiary (LOW confidence)

- pydantic v2 field_validator execution order with multiple decorators on same field [ASSUMED — low confidence; easily verifiable with a unit test]

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new packages; all libraries already installed and verified in Phase 1
- Architecture: HIGH — all patterns are direct reads of existing code plus well-known Flask-Login behavior
- Pitfalls: HIGH — directly derived from `.planning/research/PITFALLS.md` which was written from codebase analysis
- SEC-05 complexity extension: MEDIUM — requirement text is ambiguous; research recommends interpretation
- Pydantic v2 field_validator ordering: LOW — should be verified with a test

**Research date:** 2026-05-19
**Valid until:** Phase 2 execution (stable domain — Flask/React Router/Pydantic APIs are not changing)
