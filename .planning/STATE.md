---
gsd_state_version: 1.0
milestone: v1.0
milestone_name: milestone
status: executing
last_updated: "2026-05-27T09:14:01.444Z"
progress:
  total_phases: 5
  completed_phases: 4
  total_plans: 17
  completed_plans: 13
  percent: 76
---

# Project State: Form Fitness Modernization

**Last updated:** 2026-05-21
**Updated by:** executor (04-04 complete — checkpoint: human-verify)

---

## Project Reference

**Core Value:** A user opens the dashboard, picks an exercise, and gets live, accurate rep counting and form grading from their webcam — no install, no setup.

**Current Focus:** Phase 05 — browser-based-camera-capture-pivot-acquisition-from-server-s

**Milestone:** Modernization (UI Revamp + Security Hardening + Containerization)

---

## Current Position

Phase: 05 (browser-based-camera-capture-pivot-acquisition-from-server-s) — EXECUTING
Plan: 1 of 4
**Phase:** 1 — Backend Refactor
**Plan:** None yet (phase not started)
**Status:** Executing Phase 05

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

**Plans executed:** 10
**Plans succeeded first try:** 10
**Plans required repair:** 0
**Repair budget consumed:** 0/2 per plan

---

## Accumulated Context

### Roadmap Evolution

- Phase 5 added (2026-05-27): Browser-based camera capture — pivot acquisition from server-side OpenCV to browser `getUserMedia()` + WebSocket frame streaming, to enable online deployment and native camera-permission UX. De-risk WS frame-shipping latency first. See `.planning/notes/camera-docker-host-split.md`.

### Key Decisions (locked in by research)

- **gunicorn worker model:** `gthread` (NOT `gevent`) — `cv2.VideoCapture.read()` is a blocking C extension; gevent cannot yield inside it. Config: `workers=1, threads=4, timeout=0, preload_app=True`
- **Camera registry key:** `current_user.id` — requires `@login_required` on all camera/SSE endpoints (Phase 2 gates this)
- **Tailwind migration:** All 18 legacy CSS files deleted in the same commit as Tailwind init + index.css replacement (UI-02) — incremental migration causes specificity wars
- **shadcn init sequence:** Must pre-seed index.css with @import "tailwindcss" + tsconfig aliases BEFORE running shadcn init (it validates both before proceeding)
- **react-is override:** Added to package.json before installing recharts to prevent ERESOLVE with React 19 (Pitfall 2)
- **dark-only ThemeProvider (D-14):** Always applies dark class regardless of stored value; clearing localStorage still renders dark via FOUC fallback "dark"
- **AppShell/FAB placement (04-02):** CoachBlazeFab rendered by App.tsx inside AppShell children to avoid circular imports — AppShell itself stays generic
- **Grade vocabulary (04-03):** BINARY — backend emits only GOOD/BAD; GradeBadge maps GOOD→green, BAD→red, else→yellow (defensive fallback, OQ-1 resolved)
- **MJPEG state machine (04-03):** driven by img.onError ONLY — healthy MJPEG never fires terminal onLoad (Pitfall 5); Retry cache-busts src with Date.now() key
- **Glassmorphism scope (04-03):** backdrop-blur ONLY on VideoCard overlay grade badge; all content cards solid bg-zinc-800 (UI-16)
- **Sidebar footer auth (T-04-AUTH):** AppSidebar fetches /api/auth/check_auth then /api/auth/profile as fallback for email; shows "User" fallback if unauthenticated
- **XSS guard (T-04-XSS):** ChatMessage.tsx renders plain {chat.text} — no dangerouslySetInnerHTML — React JSX escaping is the safety layer
- **RequireAuth guard preserved (T-04-EOP):** AppShell wraps authed routes INSIDE RequireAuth; guard not removed when adding the sidebar shell
- **T-04-V7 applied:** Login/Signup show generic "Incorrect email or password." — raw backend data.error only console.error'd (no trace in UI)
- **Profile relative URL bug fixed:** Original profile.tsx used relative "api/mongoget" (no leading slash); rebuilt with "/api/mongoget"
- **Auth forms inlined (D-10 complete):** AuthForm.tsx fetch logic inlined into centered Card forms; AuthForm.tsx deleted
- **Carousel deleted (D-08 complete):** Carousel.tsx deleted; Home rebuilt as hero + feature Cards
- **Home Get-Started gate:** check_auth → /dashboard if authenticated, else /signup (preserved from original)
- **FOUC script (T-04-IH):** Static literals only in inline script — no interpolated/untrusted data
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

**To resume:** Phase 04 Plan 04 complete (checkpoint reached — human verify). All 4 plans of Phase 4 implementation are done; awaiting human visual verification of Logger/Login/Signup/Profile/Home pages.

**Files of interest for verification:**

- `frontend/src/pages/workoutlogger/workoutlogger.tsx` — Table + Dialog + AlertDialog + Skeleton (plan 04)
- `frontend/src/pages/login.tsx` — centered Card form with inline validation (plan 04)
- `frontend/src/pages/signup.tsx` — centered Card form with inline validation (plan 04)
- `frontend/src/pages/profile.tsx` — Card grid + Avatar + Skeleton loading (plan 04)
- `frontend/src/pages/home.tsx` — hero + feature Cards (plan 04)
- `frontend/src/components/AuthForm.tsx` — DELETED (D-10)
- `frontend/src/components/Carousel.tsx` — DELETED (D-08)

---

*State initialized: 2026-05-19*
