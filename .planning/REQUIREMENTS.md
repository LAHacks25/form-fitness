# Requirements: Form Fitness Modernization

**Defined:** 2026-05-19
**Core Value:** A user opens the dashboard, picks an exercise, and gets live, accurate rep counting and form grading from their webcam — no install, no setup. Everything else (auth, history, chatbot coach) serves this loop.

---

## v1 Requirements

Requirements for this modernization milestone. Each maps to a roadmap phase.

### Backend Refactor (REF)

- [ ] **REF-01**: Camera and exercise state are no longer module-level globals — replaced by a `CameraService` registry keyed by session/user
- [ ] **REF-02**: Each camera lifecycle runs in a dedicated `daemon=True` background thread; HTTP routes consume frames from a bounded `queue.Queue` (never call OpenCV directly)
- [ ] **REF-03**: MoveNet model loads exactly once at app startup (in `create_app()`), stored on the Flask `app` object, injected into camera/pose services
- [ ] **REF-04**: Backend code is restructured into clean layers — blueprints (HTTP adapters, <15 lines per handler), services (business logic, zero Flask imports), repositories (the only pymongo callers), schemas (pydantic models at boundaries)
- [ ] **REF-05**: Auth, workout, and pose logic live in dedicated service modules (`AuthService`, `WorkoutService`, `PoseService`)
- [ ] **REF-06**: Pydantic schemas validate every API input at the blueprint boundary; a `ValidationError` handler returns HTTP 422 (not a 500 with traceback)
- [ ] **REF-07**: Redundant `perceiver.detect()` call removed from pushups `update_reps()` (one detect per frame, not two)
- [ ] **REF-08**: Bug fix — `/api/auth/profile` no longer raises `AttributeError` when `username` is missing (apply `getattr` fallback from `check_auth`)
- [ ] **REF-09**: Bug fix — `LogoutButton` awaits the response JSON before navigating
- [ ] **REF-10**: Bug fix — duplicate `/dashboard` route removed from `App.tsx`
- [ ] **REF-11**: Bug fix — workout logger search filter actually filters the rendered list (`filtered.map`, not `workouts.map`)
- [ ] **REF-12**: Exercise-specific endpoint `/api/pushup_data_stream` renamed to an exercise-agnostic path (e.g. `/api/exercise_data_stream`) and all callers updated
- [ ] **REF-13**: Frontend TypeScript runs with `"strict": true` everywhere; remaining `any` types replaced with proper types

### Security Hardening (SEC)

- [ ] **SEC-01**: CORS restricted to known origins (`http://localhost:5173` for dev, configurable production origin) — no wildcard
- [ ] **SEC-02**: Session cookies set `HTTPOnly=True`, `SameSite=Lax`, `Secure=True` (Secure gated on `ENV=production`)
- [ ] **SEC-03**: Flask startup asserts `SECRET_KEY` is set; missing key raises and aborts boot
- [ ] **SEC-04**: `DEBUG` reads from `FLASK_DEBUG` env var, defaults to `false`; hardcoded `True` removed
- [ ] **SEC-05**: `/api/auth/register` and `/api/auth/login` validate that email and password are non-empty strings; email format and minimum password length enforced before any DB or bcrypt call
- [ ] **SEC-06**: Auth0 SDK (`@auth0/auth0-react`) and `Auth0Provider` wrapper removed from frontend; dependency dropped from `package.json`
- [ ] **SEC-07**: Camera and SSE endpoints require authentication (`@login_required`)
- [ ] **SEC-08**: Frontend has a protected route guard that redirects unauthenticated users from `/dashboard`, `/profile`, and `/workouttracker` to `/login`

### Containerization (DOCK)

- [ ] **DOCK-01**: Backend `Dockerfile` is multi-stage on `python:3.10-slim-bookworm`; final image uses `opencv-python-headless` and runs under `gunicorn` with the `gthread` worker class (`workers=1`, `threads=4`, `timeout=0`, `preload_app=true`)
- [ ] **DOCK-02**: MoveNet SavedModel is baked into the backend image during build via `TFHUB_CACHE_DIR=/app/models` and a build-stage `hub.load(...)` call — no runtime download
- [ ] **DOCK-03**: Frontend `Dockerfile` is multi-stage: `node:22-alpine` build stage producing the Vite bundle, `nginx:stable-alpine` runtime stage serving it
- [ ] **DOCK-04**: `nginx.conf` reverse-proxies `/api/*` to the backend with `proxy_buffering off`, `proxy_read_timeout 3600s`, `proxy_http_version 1.1`, and a cleared `Connection` header so MJPEG and SSE streams stay open
- [ ] **DOCK-05**: `docker-compose.yml` declares `backend`, `frontend`, and `mongo` services with a named `mongo_data` volume, internal network, exposed ports (5000/5173/27017), and healthchecks on each service
- [ ] **DOCK-06**: `.env.example` files at repo root and `backend/` document every required env var (`SECRET_KEY`, `MONGO_URI`, `FLASK_DEBUG`, `CORS_ORIGINS`, `VITE_GEMINI_API_URL`, etc.) with safe defaults
- [ ] **DOCK-07**: `docker compose up` from a fresh clone (after filling `.env`) brings up the full stack with one command on Linux; healthchecks become healthy within 60 s
- [ ] **DOCK-08**: README documents the macOS Docker camera limitation explicitly — on macOS, run the backend on host via `python run.py` because Docker Desktop cannot pass `/dev/video*` into containers
- [ ] **DOCK-09**: `requirements.txt` is generated from `environment.yml` with exact pins (`==`) for reproducible image builds; `environment.yml` continues to use ranges for local dev

### UI Revamp (UI)

- [ ] **UI-01**: Tailwind CSS v4 (`tailwindcss`, `@tailwindcss/vite`) and shadcn/ui v4 are installed and configured via `npx shadcn@latest init -t vite`
- [ ] **UI-02**: All 7 per-page `.css` files (`dashboard.css`, `home.css`, `login.css`, `signup.css`, `profile.css`, `workoutlogger.css`, and component-level CSS) are deleted in the same commit as Tailwind init
- [ ] **UI-03**: App defaults to dark mode via shadcn `ThemeProvider`; an inline FOUC-prevention `<script>` in `index.html` sets the `dark` class before React mounts
- [ ] **UI-04**: Color tokens preserve the existing thematic palette — `primary` violet `#6c3bee`, `accent-teal` `#2d4849`, `accent-red` `#7D3C3C` — applied as shadcn CSS variables
- [ ] **UI-05**: A sidebar nav (shadcn `Sidebar`) replaces the current top `Navbar` for the main app
- [x] **UI-06**: Dashboard hero shows a split layout — live video card (rounded corners, soft shadow, glassmorphic overlay badge) on one side, rep counter + grade panel on the other
- [x] **UI-07**: Rep counter uses `text-7xl font-black tabular-nums`; each new rep triggers a Framer Motion spring pulse (~150 ms, stiffness 400)
- [x] **UI-08**: Form grade displays as a color-coded shadcn `Badge` (green/yellow/red) with a Recharts axis-free sparkline of recent grades beneath it
- [x] **UI-09**: Exercise selector uses shadcn `Tabs` as a 3-pill segmented control (pushups / leg raise / shoulder press) — no `<select>` dropdown
- [ ] **UI-10**: Workout Logger page uses shadcn `Table`, `Dialog` for add/edit, and `AlertDialog` for delete confirmations
- [ ] **UI-11**: Login and Signup are centered shadcn `Card` forms with inline validation messages
- [ ] **UI-12**: Profile page rebuilt with shadcn `Card` layout for stats and account actions
- [ ] **UI-13**: Home / landing page rebuilt with a hero section and feature cards using the new design language
- [x] **UI-14**: Skeleton loading states (shadcn `Skeleton`) render anywhere data is fetched; non-blocking feedback uses Sonner toasts
- [ ] **UI-15**: Page transitions use Framer Motion `AnimatePresence` with 250 ms ease-out
- [x] **UI-16**: Glassmorphism is used only on the live-video overlay badge — content cards stay solid `bg-zinc-800` to preserve WCAG AA contrast

---

## v2 Requirements

Deferred to a future milestone — tracked but not in scope here.

### Stats & Visualizations (STAT)

- **STAT-01**: Activity rings on Home/Profile (Recharts `RadialBarChart`) showing weekly rep/exercise/streak totals
- **STAT-02**: Streak heatmap (GitHub-style) of workout days
- **STAT-03**: Stat cards with trend arrows (week-over-week deltas)
- **STAT-04**: MongoDB aggregation queries powering the above

### Multi-user (MUSER)

- **MUSER-01**: Concurrent camera streams for multiple users (architecturally enabled by REF-01/02; UX not designed)
- **MUSER-02**: Per-user MoveNet model isolation if needed

### Productionization (PROD)

- **PROD-01**: Real CI/CD pipeline (GitHub Actions) for build/test/push
- **PROD-02**: Cloud deployment target chosen and Terraform/Compose provisioned
- **PROD-03**: Self-hosted MongoDB replacing Atlas free tier in prod
- **PROD-04**: Centralized logging + error tracking (Sentry)

---

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---|---|
| Mobile native apps (iOS/Android) | Web-only — Apple Fitness *aesthetic*, not iOS app |
| New exercise types | Only pushups, leg raise, shoulder press in scope — adding more is a separate milestone |
| Replacing custom Flask auth with Auth0 | Only removing the dead Auth0 SDK; Flask-Login stays the auth source |
| Webcam inside the Docker container on macOS | Docker Desktop on macOS cannot pass `/dev/video*` — accepted architectural limitation, host runs backend for dev |
| Migrating Atlas → self-hosted Mongo in production | Compose includes Mongo for local dev only — prod backing store is a separate decision (v2) |
| Real CI/CD pipeline | Dockerfile + compose is the deliverable, not deployment — v2 |
| Adding new test framework / suite | Refactor must not regress functional behavior, but introducing pytest/vitest is deferred |
| Activity rings / streaks / charts | Deferred to v2 (STAT-*) — requires Mongo aggregation work outside this milestone |

---

## Traceability

| Requirement | Phase | Status |
|---|---|---|
| REF-01 | Phase 1 | Pending |
| REF-02 | Phase 1 | Pending |
| REF-03 | Phase 1 | Pending |
| REF-04 | Phase 1 | Pending |
| REF-05 | Phase 1 | Pending |
| REF-06 | Phase 1 | Pending |
| REF-07 | Phase 1 | Pending |
| REF-08 | Phase 1 | Pending |
| REF-09 | Phase 1 | Pending |
| REF-10 | Phase 1 | Pending |
| REF-11 | Phase 1 | Pending |
| REF-12 | Phase 1 | Pending |
| REF-13 | Phase 1 | Pending |
| SEC-01 | Phase 2 | Pending |
| SEC-02 | Phase 2 | Pending |
| SEC-03 | Phase 2 | Pending |
| SEC-04 | Phase 2 | Pending |
| SEC-05 | Phase 2 | Pending |
| SEC-06 | Phase 2 | Pending |
| SEC-07 | Phase 2 | Pending |
| SEC-08 | Phase 2 | Pending |
| DOCK-01 | Phase 3 | Pending |
| DOCK-02 | Phase 3 | Pending |
| DOCK-03 | Phase 3 | Pending |
| DOCK-04 | Phase 3 | Pending |
| DOCK-05 | Phase 3 | Pending |
| DOCK-06 | Phase 3 | Pending |
| DOCK-07 | Phase 3 | Pending |
| DOCK-08 | Phase 3 | Pending |
| DOCK-09 | Phase 3 | Pending |
| UI-01 | Phase 4 | Pending |
| UI-02 | Phase 4 | Pending |
| UI-03 | Phase 4 | Pending |
| UI-04 | Phase 4 | Pending |
| UI-05 | Phase 4 | Pending |
| UI-06 | Phase 4 | Complete (04-03) |
| UI-07 | Phase 4 | Complete (04-03) |
| UI-08 | Phase 4 | Complete (04-03) |
| UI-09 | Phase 4 | Complete (04-03) |
| UI-10 | Phase 4 | Pending |
| UI-11 | Phase 4 | Pending |
| UI-12 | Phase 4 | Pending |
| UI-13 | Phase 4 | Pending |
| UI-14 | Phase 4 | Complete (04-03) |
| UI-15 | Phase 4 | Pending |
| UI-16 | Phase 4 | Complete (04-03) |

**Coverage:**
- v1 requirements: **46 total** (13 REF + 8 SEC + 9 DOCK + 16 UI)
- Mapped to phases: **46/46**
- Unmapped: **0**

---

*Requirements defined: 2026-05-19*
*Last updated: 2026-05-19 — traceability populated by roadmapper*
