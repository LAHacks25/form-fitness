---
phase: 2
slug: security-hardening
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-19
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

Already installed by Phase 1 Wave 0 — no new infra needed.

| Property | Value |
|---|---|
| **Framework** | pytest 7.4.x (backend), vitest 2.1.x (frontend) |
| **Config file** | `backend/pyproject.toml` (existing), `frontend/vitest.config.ts` (existing) |
| **Quick run command** | `cd backend && pytest tests/test_config.py tests/test_security.py -x -q` |
| **Full suite command** | `cd backend && pytest tests/ -x -q && cd ../frontend && npx tsc --noEmit && npx vitest run` |
| **Estimated runtime** | ~10 seconds (fast tests only; integration tests with `app` fixture skipped per Phase 1 verification gap) |

---

## Sampling Rate

- **After every task commit:** Run the targeted test for that change (e.g., `pytest tests/test_config.py -x -q` after touching `config.py`)
- **After every plan:** Run the full fast suite
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 15 seconds

---

## Per-Task Verification Map

Filled by the planner. Expected shape per task:
- Config tests: `pytest tests/test_config.py -x -q` with monkeypatched env vars
- CORS tests: Flask test client + `Origin` header inspection
- Cookie flag tests: `app.config['SESSION_COOKIE_*']` assertions
- @login_required tests: unauthenticated GET to `/api/video_feed` → 401 (not 302)
- Auth0 removal: `grep -c '@auth0/auth0-react' frontend/package.json` == 0
- Frontend RequireAuth: vitest with mocked `fetch('/api/auth/check_auth')`

---

## Wave 0 Requirements

None — Phase 1 already installed pytest + pytest-flask + vitest + @testing-library/react. New test files in Phase 2 just extend the existing infrastructure.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|---|---|---|---|
| `curl -H "Origin: http://evil.com"` to `/api/ping` receives no `Access-Control-Allow-Origin` header | SEC-01 | Requires running Flask process | (1) `python backend/run.py` (2) `curl -i -H "Origin: http://evil.com" http://localhost:5000/api/ping` (3) Confirm response headers do NOT include `Access-Control-Allow-Origin` |
| Browser DevTools shows session cookie with `HttpOnly`, `SameSite=Lax`, `Secure` (in prod) | SEC-02 | Browser-level inspection | (1) Run backend with `ENV=production python backend/run.py` (2) Login via dashboard (3) DevTools → Application → Cookies → verify flags |
| Boot with `SECRET_KEY=""` raises immediately | SEC-03 | Requires bypassing .env | (1) `SECRET_KEY="" python backend/run.py` (2) Confirm immediate RuntimeError with helpful message |
| Unauthenticated `/api/video_feed` returns 401 with JSON, not 302 redirect | SEC-07 | Requires live Flask | (1) `curl -i http://localhost:5000/api/video_feed` (2) Confirm HTTP/1.1 401 + JSON body, not 302 + HTML |
| Unauthenticated user redirected from /dashboard to /login | SEC-08 | Browser-level routing | (1) Clear cookies (2) Navigate to `http://localhost:5173/dashboard` (3) Confirm redirect to `/login` |

---

## Validation Sign-Off

- [ ] All tasks have automated verify or are in Manual-Only table (filled by planner)
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references (none — infra reused from Phase 1)
- [ ] No watch-mode flags
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter (after planner fills the map)

**Approval:** pending
