# Roadmap: Form Fitness Modernization

**Project:** Form Fitness
**Core Value:** A user opens the dashboard, picks an exercise, and gets live, accurate rep counting and form grading from their webcam — no install, no setup.
**Milestone:** Modernization — UI Revamp + Security Hardening + Containerization
**Created:** 2026-05-19

---

## Phases

- [x] **Phase 1: Backend Refactor** - Replace global camera state with a service registry, introduce clean service layers, fix all known bugs ✓ 2026-05-19
- [x] **Phase 2: Security Hardening** - Restrict CORS, harden cookies and session config, add input validation, remove dead Auth0 code, gate endpoints ✓ 2026-05-20
- [x] **Phase 3: Containerization** - Multi-stage Dockerfiles, nginx streaming proxy, docker-compose single-command bring-up, baked MoveNet weights ✓ 2026-05-20 (pending docker smoke)
- [ ] **Phase 4: UI Revamp** - Tailwind v4 + shadcn/ui foundation, Apple Fitness–style dark theme, redesigned dashboard and all pages

---

## Phase Details

### Phase 1: Backend Refactor

**Goal**: The backend runs on a clean service architecture with no module-level mutable globals, a single model load at startup, and all known bugs resolved
**Depends on**: Nothing (first phase)
**Requirements**: REF-01, REF-02, REF-03, REF-04, REF-05, REF-06, REF-07, REF-08, REF-09, REF-10, REF-11, REF-12, REF-13
**Success Criteria** (what must be TRUE):

  1. Starting gunicorn with `--workers 2` produces a live MJPEG feed (not a black screen) — camera state is no longer per-worker global
  2. Each Flask route handler is under 15 lines and imports nothing from `flask` inside service modules
  3. Submitting a malformed API request (empty body to `/api/auth/register`) returns HTTP 422 with a structured error — not a 500 traceback
  4. All four known bugs are gone: workout search filter works, `/api/auth/profile` never raises `AttributeError`, `LogoutButton` awaits logout before navigating, duplicate `/dashboard` route is removed
  5. MoveNet inference runs once per frame (not twice) during a pushup session; TypeScript compiles with `"strict": true` and no `any` types

**Plans**: TBD

### Phase 2: Security Hardening

**Goal**: The app enforces origin restrictions, secure session cookies, a required `SECRET_KEY`, environment-driven debug mode, and authenticated-only access to camera and SSE endpoints
**Depends on**: Phase 1
**Requirements**: SEC-01, SEC-02, SEC-03, SEC-04, SEC-05, SEC-06, SEC-07, SEC-08
**Success Criteria** (what must be TRUE):

  1. A `curl` request with `Origin: http://evil.com` to any `/api/` endpoint receives no `Access-Control-Allow-Origin` header in the response
  2. Browser DevTools → Application → Cookies shows the session cookie with `HttpOnly` checked, `SameSite=Lax`, and `Secure` present in production
  3. Starting the Flask app with `SECRET_KEY` unset raises an error at boot — the app never silently runs with a `None` key
  4. An unauthenticated `GET /api/video_feed` or `GET /api/exercise_data_stream` request receives HTTP 401 (not a live stream)
  5. The `@auth0/auth0-react` package is absent from `package.json`; the frontend SPA redirects unauthenticated users from `/dashboard`, `/profile`, and `/workouttracker` to `/login`

**Plans**: 3 plans
Plans:

- [ ] 02-01-PLAN.md — Backend boot-time hardening: CORS allowlist (SEC-01) + session cookie flags (SEC-02) + SECRET_KEY assertion (SEC-03) + DEBUG env toggle (SEC-04)
- [ ] 02-02-PLAN.md — Auth gating + password complexity: `@login_required` on camera/SSE + `unauthorized_handler` JSON 401 + `_session_id()` swap (SEC-07) + RegisterRequest digit/uppercase validators (SEC-05)
- [ ] 02-03-PLAN.md — Frontend cleanup + route guard: Auth0 SDK removal (SEC-06) + `RequireAuth` wrapper around `/dashboard`, `/profile`, `/workouttracker` (SEC-08)

### Phase 3: Containerization

**Goal**: A single `docker compose up` (after filling `.env`) brings up the full stack — backend, frontend, and MongoDB — with healthchecks, persistent data, and streaming endpoints that stay alive through nginx
**Depends on**: Phase 1
**Requirements**: DOCK-01, DOCK-02, DOCK-03, DOCK-04, DOCK-05, DOCK-06, DOCK-07, DOCK-08, DOCK-09
**Success Criteria** (what must be TRUE):

  1. `docker compose up` from a fresh clone reaches healthy status for all three services within 60 seconds and the app is accessible at `http://localhost` with no errors in compose logs
  2. Container startup logs show no "Downloading" or "tfhub.dev" fetch — MoveNet weights are baked into the backend image
  3. `docker images form-fitness-backend` shows a final image under 1.5 GB
  4. `docker compose down && docker compose up` preserves all previously logged workouts (named `mongo_data` volume survives)
  5. `curl localhost/api/ping` responds in under 1 second while a browser tab has `/api/video_feed` open — gunicorn's gthread worker is not blocked by the stream

**Plans**: 3 plans
Plans:

- [ ] 03-01-PLAN.md — Backend image + code fixes: multi-stage Dockerfile + gthread gunicorn (DOCK-01) + baked MoveNet (DOCK-02) + pinned requirements.txt (DOCK-09) + wsgi.py + conditional-TLS fix
- [ ] 03-02-PLAN.md — Frontend image + nginx: node→nginx multi-stage Dockerfile (DOCK-03) + streaming reverse-proxy nginx.conf (DOCK-04)
- [ ] 03-03-PLAN.md — Compose + env + docs: docker-compose.yml (DOCK-05) + .env.example files (DOCK-06) + one-command bring-up smoke (DOCK-07) + macOS camera README (DOCK-08)

### Phase 4: UI Revamp

**Goal**: Every page renders with the Apple Fitness–style dark theme using Tailwind v4 and shadcn/ui components; per-page CSS files are eliminated; the dashboard hero delivers the core webcam workout experience with live rep counter, grade badge, and exercise selector
**Depends on**: Nothing (independent — can run after Phase 1 or in parallel with Phase 3)
**Requirements**: UI-01, UI-02, UI-03, UI-04, UI-05, UI-06, UI-07, UI-08, UI-09, UI-10, UI-11, UI-12, UI-13, UI-14, UI-15, UI-16
**Success Criteria** (what must be TRUE):

  1. Hard-refreshing any page shows a dark UI immediately with no white flash; `localStorage.removeItem('vite-ui-theme')` followed by refresh still renders dark
  2. `grep -r "\.css" frontend/src/pages/` returns zero results — all 7 per-page CSS files are deleted in the same commit as Tailwind initialization
  3. The dashboard hero shows live video in a rounded card alongside a `text-7xl` rep counter that spring-pulses on each new rep and a color-coded grade badge with sparkline beneath it
  4. The exercise selector uses shadcn `Tabs` (3-pill segmented control); the workout logger uses shadcn `Table` with working search filter, `Dialog` for add/edit, and `AlertDialog` for delete
  5. Chrome accessibility audit on the dashboard page reports zero contrast errors; glassmorphism appears only on the video overlay badge, not on content cards

**Plans**: 4 plans
Plans:
**Wave 1**

- [x] 04-01-PLAN.md — Foundation: Tailwind v4 + shadcn init, @/ alias, OKLCH tokens, FOUC script, ThemeProvider + Toaster, test polyfills, delete ALL legacy CSS in init commit (UI-01/02/03/04/14) ✓ 2026-05-20

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 04-02-PLAN.md — App shell + routing + chat: Sidebar shell (collapsible icon-rail), footer user menu + restyled Logout, AnimatePresence page transitions, Coach Blaze FAB + Sheet (UI-05/15) ✓ 2026-05-20
- [x] 04-03-PLAN.md — Dashboard hero: useExerciseStream hook, VideoCard state machine, spring-pulse RepCounter, GradeBadge + sparkline, 3-pill ExerciseTabs (UI-06/07/08/09/16/14) ✓ 2026-05-21 (checkpoint: human-verify)
- [x] 04-04-PLAN.md — Pages: Workout Logger (Table/Dialog/AlertDialog/Skeleton), Login/Signup Card forms, Profile Card grid, Home hero + feature cards (UI-10/11/12/13/14) ✓ 2026-05-20 (checkpoint: human-verify)

**UI hint**: yes

---

## Progress Table

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Backend Refactor | 3/3 | Complete | 2026-05-19 |
| 2. Security Hardening | 3/3 | Complete | 2026-05-20 |
| 3. Containerization | 3/3 | Complete (pending docker smoke) | 2026-05-20 |
| 4. UI Revamp | 4/4 | Executing (checkpoint: human-verify pending) | 2026-05-20 |

---

## Coverage

**v1 requirements mapped:** 46/46

| Category | Count | Phase |
|----------|-------|-------|
| REF (Backend Refactor) | 13 | Phase 1 |
| SEC (Security Hardening) | 8 | Phase 2 |
| DOCK (Containerization) | 9 | Phase 3 |
| UI (UI Revamp) | 16 | Phase 4 |

---

## Dependency Graph

```
Phase 1: Backend Refactor
    ↓
Phase 2: Security Hardening  ──→  Phase 3: Containerization
                                         (Phase 1 also feeds Phase 3 directly)

Phase 4: UI Revamp  (independent — runs last or in parallel with Phase 3)
```

**Critical ordering note:** Phase 1 (camera global-state fix) MUST complete before Phase 3 (Docker/gunicorn). Without it, multi-worker gunicorn silently produces a black MJPEG feed that is very difficult to debug inside a container.

### Phase 5: Browser-based camera capture

**Goal**: Move live camera acquisition from server-side OpenCV (`cv2.VideoCapture`) into the browser via `getUserMedia()`, streaming frames to the backend over WebSocket for MoveNet pose processing. The backend never touches a webcam device — enabling online/cloud deployment and full Docker containerization on any platform — while the browser provides the native camera-permission prompt and device selection. Existing MoveNet inference and exercise grading/rep logic are preserved; only the acquisition + transport layer is rewritten.
**Depends on**: Phase 4
**Requirements**: P5-CAM-01, P5-WS-01, P5-CLIENT-01, P5-RECONNECT-01, P5-PERMISSION-01 (new) | revises SEC-07, DOCK-01, DOCK-04, DOCK-07 | supersedes REF-02, DOCK-08
**Success Criteria** (what must be TRUE):

  1. Starting a workout triggers the browser's native camera-permission prompt; the user can pick which camera in the browser, with no server-side device index involved
  2. The backend contains no `cv2.VideoCapture` call in the live path; it receives frames over WebSocket and returns keypoints + exercise metrics
  3. The full stack (including the backend) runs in Docker with `docker compose up` on macOS, and pose detection works end-to-end through the browser
  4. Rep counting and form grading remain correct — frame ordering is preserved across the transport (no dropped/reordered-frame regressions vs. the MJPEG baseline)
  5. Live feed feels responsive (perceived latency comparable to the current MJPEG feed) at a usable frame rate

**De-risk first**: spike WebSocket frame-shipping latency/bandwidth before committing to the full rewrite. Architecture + rationale documented in `.planning/notes/camera-docker-host-split.md`.

**Plans**: 4 plans
Plans:
**Wave 1**
- [x] 05-01-PLAN.md — Backend WS pose endpoint: flask-sock + Sock extension, /api/pose handler (manual auth, per-conn Perceiver, frame-id loop), create_app wiring (old path kept)
- [x] 05-02-PLAN.md — Frontend WS client: WebSocket test mock + rewritten VideoCard (getUserMedia + canvas + skeleton overlay, 6 states) + useWorkoutSession hook + dashboard/ExerciseTabs rewire
**Wave 2** *(after Wave 1 — shares backend/app/__init__.py with 05-01)*
- [x] 05-03-PLAN.md — Remove old OpenCV path: delete MJPEG/SSE/session endpoints, strip CameraWorker + cv2.VideoCapture, drop CAMERA_INDEX, update gunicorn
**Wave 3** *(after both ends + removal)*
- [ ] 05-04-PLAN.md — Docker/nginx wiring: nginx WS upgrade headers, backend platform: linux/arm64 in compose, docs update, end-to-end human smoke test

---

*Roadmap created: 2026-05-19*
*Last updated: 2026-05-21 after 04-04 remaining pages (checkpoint: human-verify)*
