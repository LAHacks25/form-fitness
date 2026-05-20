---
gsd_state_version: 1.0
milestone: v1.0
milestone_name: milestone
status: executing
last_updated: "2026-05-20T23:56:08.624Z"
progress:
  total_phases: 4
  completed_phases: 3
  total_plans: 13
  completed_plans: 9
  percent: 69
---

# Project State: Form Fitness Modernization

**Last updated:** 2026-05-19
**Updated by:** roadmapper (initialization)

---

## Project Reference

**Core Value:** A user opens the dashboard, picks an exercise, and gets live, accurate rep counting and form grading from their webcam — no install, no setup.

**Current Focus:** Phase 1 — Backend Refactor

**Milestone:** Modernization (UI Revamp + Security Hardening + Containerization)

---

## Current Position

**Phase:** 1 — Backend Refactor
**Plan:** None yet (phase not started)
**Status:** Ready to execute

```
Progress: [░░░░░░░░░░░░░░░░░░░░] 0% (0/4 phases complete)
```

---

## Phase Summary

| Phase | Name | Status | Completed |
|-------|------|--------|-----------|
| 1 | Backend Refactor | Not started | - |
| 2 | Security Hardening | Not started | - |
| 3 | Containerization | Not started | - |
| 4 | UI Revamp | Not started | - |

---

## Performance Metrics

**Plans executed:** 0
**Plans succeeded first try:** 0
**Plans required repair:** 0
**Repair budget consumed:** 0/2 per plan

---

## Accumulated Context

### Key Decisions (locked in by research)

- **gunicorn worker model:** `gthread` (NOT `gevent`) — `cv2.VideoCapture.read()` is a blocking C extension; gevent cannot yield inside it. Config: `workers=1, threads=4, timeout=0, preload_app=True`
- **Camera registry key:** `current_user.id` — requires `@login_required` on all camera/SSE endpoints (Phase 2 gates this)
- **Tailwind migration:** All 7 per-page `.css` files deleted in the same commit as `npx shadcn@latest init` — incremental migration causes specificity wars
- **macOS Docker camera:** Not possible (Docker Desktop cannot pass `/dev/video*`). Backend runs on host for dev; Docker is the Linux deployment artifact. NO `devices:` block in compose.
- **MoveNet bake path:** `ENV TFHUB_CACHE_DIR=/app/models` + build-stage `hub.load(...)` — both must be present or runtime re-downloads
- **Service layer scope:** Plain Python modules, no ABCs, no DI framework — ~200 lines total for `camera_service.py`, `auth_service.py`, `workout_service.py`
- **Base image:** `python:3.10-slim-bookworm` (NOT `tensorflow/tensorflow:*` — 2+ GB bloat; NOT Alpine — musl incompatible with TF glibc wheels)
- **opencv variant:** `opencv-python-headless` only — saves ~200 MB vs `opencv-python` with no functional difference in server context
- **SameSite:** `Lax` (NOT `Strict` — Strict blocks cross-origin Vite dev proxy calls)
- **`/api/pushup_data_stream` rename:** Rename to `/api/exercise_data_stream` in Phase 1; update nginx config in Phase 3 to match

### Phase 1 Constraints

- `REF-01/REF-02` (camera global state fix) is the single most critical refactor — must land before Phase 3 introduces gunicorn
- `REF-06` (Pydantic `ValidationError` → 422) requires registering `@app.errorhandler(ValidationError)` at app startup before any endpoint is protected
- `REF-03` (model load once in `create_app()`) sets up `app.movenet_module` used by Phase 3's `preload_app=True`
- `REF-13` (strict TypeScript) — enforce `"strict": true` in `tsconfig.json`; may surface new errors in pages touched in Phase 4

### Blockers

None at initialization.

### Open Questions

1. `requirements.txt` generation path (Phase 3): `/usr/local/lib/python3.10/dist-packages` vs `/install` — test during DOCK-09
2. nginx `nginx.conf` final container path — must match directory layout decided in DOCK-03
3. MongoDB aggregation queries for activity rings (UI-08 sparkline is in scope; full rings are v2/STAT-*)
4. `CameraService` session_id source: `current_user.id` requires `@login_required` to already be applied (Phase 2) — Phase 1 builds the registry; Phase 2 gates access

### Todos

- [ ] Confirm `/api/exercise_data_stream` as the canonical renamed path (REF-12) before Phase 3 nginx config is written
- [ ] Decide whether to fix `initialWorkouts` dead code and empty `package-lock.json` files in Phase 1 (low risk, improves clarity)

---

## Session Continuity

**To resume:** Read `.planning/ROADMAP.md` for phase structure, then run `/gsd:plan-phase 1` to begin Phase 1 planning.

**Files of interest for Phase 1:**

- `backend/app/routes.py` — global `cam` / `exercise` (REF-01/02 target)
- `backend/app/__init__.py` — `create_app()` function (REF-03/04 target)
- `backend/app/auth_routes.py` — no validation (REF-06/08 target)
- `backend/pose_estimation/exercises/pushups.py` — double `detect()` (REF-07 target)
- `backend/config.py` — hardcoded `DEBUG=True` (feeds SEC-04 in Phase 2)
- `frontend/src/App.tsx` — duplicate `/dashboard` route (REF-10 target)
- `frontend/src/pages/workoutlogger/workoutlogger.tsx` — search filter bug (REF-11 target)
- `frontend/src/components/LogoutButton.tsx` — missing `await` (REF-09 target)
- `frontend/tsconfig.json` — needs `"strict": true` (REF-13 target)

---

*State initialized: 2026-05-19*
