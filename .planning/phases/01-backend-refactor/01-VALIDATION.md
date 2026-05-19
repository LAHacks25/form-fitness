---
phase: 1
slug: backend-refactor
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-19
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | pytest 7.x (backend), vitest (frontend) — both not yet installed, Wave 0 installs |
| **Config file** | `backend/pyproject.toml` (Wave 0), `frontend/vitest.config.ts` (Wave 0) |
| **Quick run command** | `cd backend && pytest tests/ -x -q` |
| **Full suite command** | `cd backend && pytest tests/ && cd ../frontend && npm test && npm run build` |
| **Estimated runtime** | ~60 seconds |

---

## Sampling Rate

- **After every task commit:** Run quick command (backend pytest) where tests exist for that change
- **After every plan wave:** Run full suite
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

The planner will populate this section per-task once PLAN.md files are written. Each task will have one of:
- automated unit/integration test command
- behavior assertion (`curl … | grep …`, `tsc --noEmit`, etc.)
- Wave 0 dependency marker (test infra not yet installed)

Wave 0 task targets (as planned by Plans A/B/C):
- `backend/tests/conftest.py` — shared fixtures (Flask `app` fixture, `stub_movenet` fixture) — Plan A Task 1
- `backend/tests/test_pushups.py` — REF-07 (asserts `perceiver.detect.call_count == 1` per frame) — Plan A Task 3
- `backend/tests/test_auth_routes.py` — REF-08 (`getattr` username fallback) — Plan A Task 2
- `backend/tests/test_perceiver.py` — REF-03 (Perciever accepts injected module, no `hub.load` inside) — Plan B Task 1
- `backend/tests/test_camera_service.py` — REF-01, REF-02 (CameraService registry, daemon thread, bounded queue) — Plan B Task 1
- `backend/tests/test_camera_blueprint.py` — REF-12 (renamed endpoint) — Plan B Task 2
- `backend/tests/test_auth_service.py` + `test_workout_service.py` — REF-04, REF-05 — Plan C Task 1
- `backend/tests/test_blueprints_validation.py` — REF-06 (ValidationError → 422) — Plan C Task 2
- `frontend/src/components/__tests__/LogoutButton.test.tsx` — REF-09 — Plan A Task 2
- `frontend/src/pages/workoutlogger/__tests__/workoutlogger.test.tsx` — REF-11 — Plan A Task 2

---

## Wave 0 Requirements

- [ ] `backend/pyproject.toml` (or `backend/setup.cfg`) — register pytest, declare `testpaths = tests`
- [ ] Add `pytest 7.4.x` + `pytest-flask` to `backend/environment.yml`
- [ ] `backend/tests/conftest.py` — app factory fixture with stubbed MoveNet (avoid TF Hub fetch in CI)
- [ ] `frontend/vitest.config.ts` + `@testing-library/react` + `@testing-library/jest-dom`
- [ ] Add `vitest` + testing-library packages to `frontend/package.json`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Live MJPEG feed shows pose overlay without flicker | REF-01, REF-02 | Requires webcam + visual confirmation; can't run in CI | (1) `python backend/run.py` (2) Open `http://localhost:5173/dashboard`, log in, select pushups (3) Confirm video appears with skeleton overlay and rep counter increments |
| MoveNet inference frame rate ≥ 15 fps on dev laptop | REF-07 | Performance measurement requires real hardware | (1) Run dashboard with pushups (2) Check `/api/exercise_data_stream` SSE event rate ≥ 15/s via DevTools Network → EventStream |
| Gunicorn multi-worker test — `gunicorn --workers 2 --worker-class gthread --threads 4 app:create_app()` produces live MJPEG | REF-01 | Requires gunicorn install + browser test | Run command, hit `/api/video_feed`, confirm frames (not black) |

---

## Validation Sign-Off

- [ ] All tasks have automated verify or Wave 0 dependencies (filled by planner)
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify (planner constraint)
- [ ] Wave 0 covers all MISSING references (5 test files + 2 framework installs)
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter (after planner fills the map)

**Approval:** pending
