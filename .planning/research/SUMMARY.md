# Project Research Summary — Form Fitness Modernization

**Date:** 2026-05-19
**Source files:** STACK.md, FEATURES.md, ARCHITECTURE.md, PITFALLS.md
**Overall confidence:** HIGH

---

## Executive Summary

Form Fitness is a hackathon-velocity Flask + TensorFlow + React app being modernized into a polished, secure, containerized product. The core product loop (webcam pose estimation, real-time rep counting, form grading) is already functional. The modernization splits into four dimensions: UI revamp (Tailwind v4 + shadcn/ui replacing per-page CSS), security hardening (CORS, cookie flags, pydantic validation, `SECRET_KEY` assertion), backend refactor (service layer, camera registry, model bake), and containerization (multi-stage Docker, nginx, docker-compose). The only open question is order of operations — resolved below.

The single most consequential architectural decision is the gunicorn worker model. The camera pipeline requires `worker_class = "gthread"` with `workers = 1` and `threads = 4` — see *Resolved Conflicts*.

---

## Resolved Conflicts

### gunicorn worker class: gthread vs gevent → **gthread wins**

ARCHITECTURE.md specifies `gthread`. PITFALLS.md (Pitfall 5) suggested `gevent`.

**`gthread` is correct.** `cv2.VideoCapture.read()` is a blocking C extension call. Gevent's cooperative scheduler requires Python code to yield at I/O points. C extensions do not yield — they hold the greenlet loop for the entire call. At 30fps, `cap.read()` is running continuously, so the gevent worker is blocked 100% of the time and cannot serve any other request. `gthread` uses OS threads and avoids the issue.

**Definitive `gunicorn.conf.py`:**

```python
worker_class = "gthread"
workers = 1          # one webcam device, one in-memory CameraService registry
threads = 4          # MJPEG + SSE + 1-2 API threads
timeout = 0          # streaming connections must not be killed by worker watchdog
keepalive = 5
preload_app = True   # TF model loaded in master, shared via CoW fork
worker_tmp_dir = "/dev/shm"
max_requests = 0     # never recycle — would kill camera background threads
```

---

## Critical Constraints (Non-Negotiable)

1. **`gthread`, not `gevent`** — see above.
2. **`workers = 1`** — one `/dev/video0` device, one in-process `CameraService` registry.
3. **macOS Docker Desktop cannot pass `/dev/video*` into containers.** Docker is the *Linux deployment* artifact. Dev iteration on macOS keeps running `python run.py` on host. Do NOT add a `devices:` block in docker-compose. Document the constraint in `.env.example` / README.
4. **Tailwind v4 + shadcn v4 = full CSS purge in one commit.** All 7 per-page `.css` files (`dashboard.css`, `home.css`, `login.css`, `signup.css`, `profile.css`, `workoutlogger.css`, plus component CSS) deleted in the same commit as Tailwind init. Incremental migration creates specificity wars.
5. **Camera-global-state refactor must land BEFORE Docker.** Global `cam` / `global exercise` in `routes.py` silently produces a black MJPEG feed under multi-worker gunicorn — debugging this inside a container is expensive.

---

## Stack (HIGH confidence, versions verified 2026-05-19)

**Frontend additions:**
- `tailwindcss ^4.3.0` + `@tailwindcss/vite ^4.3.0`
- `shadcn ^4.7.0` (CLI: `npx shadcn@latest init -t vite`)
- `lucide-react ^1.16.0` (icons — replaces `react-icons`)
- `class-variance-authority ^0.7.1`, `clsx ^2.1.1`, `tailwind-merge ^3.6.0`
- `tw-animate-css ^1.4.0`
- `recharts` for rings/sparklines
- `framer-motion` for rep pulse + page transitions
- `sonner` for toasts (via shadcn)
- `@types/node ^25.9.1`

**Frontend removals:**
- `@auth0/auth0-react` (dead code)

**Backend additions:**
- `pydantic 2.13.4` + `email-validator 2.3.0`
- `gunicorn 26.0.0`

**Backend upgrades:**
- `flask-cors` → `6.0.2` (API-compatible, drop-in)

**Docker-only:**
- `opencv-python-headless 4.10.0.84` (NOT `opencv-python` — saves ~50 MB, no GUI deps)

**Base images:**
- Backend: `python:3.10-slim-bookworm` (NOT Alpine — musl incompatible with TF glibc wheels; NOT `tensorflow/tensorflow:2.19.0` — 580 MB GPU/Jupyter bloat for CPU-only inference)
- Frontend build: `node:22-alpine`
- Frontend serve: `nginx:stable-alpine` (NOT slim — missing proxy modules)
- MongoDB: `mongo:7.0`

---

## Features

### Table Stakes (must-have for "modern")

- Dark-first theme via shadcn CSS variables (`oklch` color space, zinc-950 background)
- **Sidebar nav** replacing the current top `Navbar` (Apple Fitness / Peloton desktop standard)
- `text-7xl font-black tabular-nums` rep counter (readable at camera distance)
- Color-coded form grade badges (green/yellow/red) instead of text grade
- 3-pill segmented exercise selector (shadcn `Tabs`) replacing `<select>`
- shadcn `Table` for workout log
- **Fix workout search filter** (one-line change — `workouts.map` → `filtered.map`)
- Centered auth forms in shadcn `Card`
- Skeleton loading states everywhere data loads
- `Sonner` toasts for non-blocking feedback

### Differentiators (selective adoption)

- **Activity rings** (Recharts `RadialBarChart`, concentric) — violet/teal/red maps to existing accent palette; requires MongoDB aggregation
- **Rep pulse** (Framer Motion spring on each SSE event, 150ms, stiffness 400)
- **Grade history sparkline** (Recharts axis-free `LineChart`, 60px tall, under the grade badge)
- Stat cards with trend arrows
- Page transitions (Framer Motion `AnimatePresence`, 250ms ease-out)
- **Glassmorphism ONLY on the video overlay badge**, never on content cards

### Anti-features (deliberately avoid)

- Neumorphism (2020-era, low contrast, WCAG fails)
- Low-contrast text on glassmorphism backgrounds
- Per-page `.css` files (delete in Tailwind migration commit)
- `<select>` dropdown for exercise picker
- Top-bar-only nav for the main app
- Horizontal stat carousels on mobile

### Color Tokens (preserves existing palette)

| Token | Value | Use |
|---|---|---|
| `background` | `oklch(0.09 0 0)` | Page background |
| `card` | `oklch(0.13 0 0)` | Card surface |
| `primary` | `#6c3bee` | Brand violet (existing accent) |
| `accent-teal` | `#2d4849` | Existing teal accent |
| `accent-red` | `#7D3C3C` | Existing muted red |
| `grade-good` | `#22c55e` | Good form |
| `grade-warn` | `#eab308` | Borderline form |
| `grade-fail` | `#ef4444` | Bad form |

---

## Architecture

**Target system:**

```
Browser → nginx:80 (SPA + reverse proxy)
        → gunicorn:8000 (1 gthread worker, 4 threads)
          → [blueprints (HTTP) → services (logic) → repositories (Mongo)]
          → MongoDB:27017
```

**Camera lifecycle:**
- `CameraService` singleton attached to `app` in `create_app()`
- Owns `{session_id: CameraWorker}` dict
- Each `CameraWorker` is a `threading.Thread(daemon=True)` running the OpenCV capture loop
- MJPEG and SSE route generators only read from `queue.Queue(maxsize=2)` — never touch OpenCV directly
- Session ID derived from `current_user.id` (requires `@login_required` on camera endpoints — currently missing)

**Service layer (kept lean):**
- Blueprints (`app/blueprints/*.py`): thin HTTP adapters, ~15 lines each — validate input with Pydantic, call service, serialize
- Services (`app/services/*.py`): all business logic, ZERO Flask imports
- Repositories (`app/repositories/*.py`): the only pymongo callers
- Schemas (`app/schemas/*.py`): Pydantic `BaseModel`s at blueprint boundaries
- **No ABCs, no DI framework.** Total service-layer code: ~200 lines.

**TF model lifecycle:**
- Loaded once in `create_app()` via `tf.saved_model.load(path)`
- With `preload_app = True`, loaded in gunicorn master process before fork
- Workers share weights via OS copy-on-write (~1.5 GB not duplicated)
- Stored on `app.movenet_module`, injected into `CameraService` constructor
- Dockerfile bakes the SavedModel into the image — `ENV TFHUB_CACHE_DIR=/app/models` + build-stage `RUN python -c "import tensorflow_hub as hub; hub.load(...)"`

**nginx (critical):**
- `proxy_buffering off` on `/api/` (MJPEG + SSE die otherwise)
- `proxy_read_timeout 3600s` (default 60s kills streams)
- `proxy_http_version 1.1` + clear `Connection` header (SSE keep-alive)
- Flask sends `X-Accel-Buffering: no` as belt-and-suspenders

---

## Pitfalls — Top 10

| # | Pitfall | Prevention | Phase |
|---|---|---|---|
| 1 | Tailwind v4 utility renames silently break shadcn components (`shadow-sm`, `rounded-sm`, `ring`) | Run `npx @tailwindcss/upgrade` before component work | UI |
| 2 | Surviving per-page `.css` files win specificity over Tailwind utilities | Delete all 7 in same commit as Tailwind init | UI |
| 3 | Dark-mode FOUC (white flash on hard reload) | Inline script in `index.html` sets `dark` class BEFORE React mounts | UI |
| 4 | Glassmorphism on content cards = WCAG AA contrast fail | Glass only on the video overlay; solid `bg-zinc-800` for content | UI |
| 5 | gevent stalls on `cv2.VideoCapture.read()` | Use `gthread` (resolved above) | Docker |
| 6 | nginx proxy buffering kills MJPEG/SSE | `proxy_buffering off`, `proxy_read_timeout 3600s` | Docker |
| 7 | TF Hub re-downloads at runtime despite baked files | Set `ENV TFHUB_CACHE_DIR=/app/models` | Docker |
| 8 | Pydantic `ValidationError` → 500 with traceback | Register `@app.errorhandler(ValidationError)` → 422 | Security |
| 9 | `SameSite=Strict` breaks cookie auth from Vite (different port) | Use `Lax`; add Vite proxy for `/api` | Security |
| 10 | Anonymous Mongo volume wiped on `docker compose down` | Declare named volume `mongo_data:/data/db` | Docker |

Full list (13 pitfalls) lives in `PITFALLS.md`.

---

## Suggested Phase Structure

Strict dependency: **Refactor → Security → Docker**. UI is independent and can run last or in parallel with Docker.

### Phase 1 — Backend Refactor (no research needed)
- Replace global `cam` / `exercise` with `CameraService` registry
- Extract `AuthService`, `WorkoutService`, `PoseService`
- Introduce Pydantic schemas at blueprint boundaries
- Move MoveNet load to `create_app()` (lazy + cached)
- Remove double `perceiver.detect()` per frame
- Fix known bugs: `username` AttributeError, `LogoutButton` missing `await`, duplicate `/dashboard` route, workout search filter
- Rename `/api/pushup_data_stream` → exercise-agnostic name

### Phase 2 — Security Hardening (no research needed)
- CORS: restrict origins to known hosts
- Cookie flags: `HTTPOnly=True`, `SameSite=Lax`, `Secure=True` (gated on env)
- `SECRET_KEY` assertion (fail-fast on missing)
- `DEBUG` from env (`FLASK_DEBUG`), default false
- Pydantic input validation + `ValidationError` handler returning 422
- Remove `@auth0/auth0-react` and `Auth0Provider` wrapper
- `@login_required` on camera + SSE endpoints

### Phase 3 — Containerization (research needed for Dockerfile structure)
- `requirements.txt` derived from Conda `environment.yml` (exact pins for reproducibility)
- `gunicorn.conf.py` (gthread, workers=1, threads=4, timeout=0, preload_app=True)
- Backend `Dockerfile` (multi-stage: builder = python:3.10-slim + pip; runtime = same base + baked MoveNet + `TFHUB_CACHE_DIR`)
- Frontend `Dockerfile` (build: node:22-alpine; serve: nginx:stable-alpine)
- `nginx.conf` (SPA serving + `/api/` reverse proxy with streaming config)
- `docker-compose.yml` (backend + frontend + mongo + named volume + healthchecks)
- `.env.example` files documenting required env vars and the macOS camera constraint
- **Flag in README:** backend runs on host on macOS for camera; Docker is for Linux deployment

### Phase 4 — Frontend UI Revamp (independent of 1-3)
- `npx shadcn@latest init -t vite` + delete 7 per-page CSS files (one commit)
- `ThemeProvider` with `defaultTheme="dark"` + inline FOUC-prevention script in `index.html`
- Dashboard (hero): split layout, sidebar nav, `text-7xl` rep counter, grade badge, exercise selector (Tabs), video overlay glass badge, rep pulse, grade sparkline
- Auth / Signup / Profile: centered Card forms, validation messages
- Workout Logger: shadcn `Table`, `Dialog` for add/edit, `AlertDialog` for delete, fixed search filter
- Home: hero section + feature cards
- Activity rings on Profile/Home (Recharts `RadialBarChart`)
- Stat cards with trend arrows

---

## Open Questions for Phase Planning

1. Dockerfile layer-copying path: `/usr/local/lib/python3.10/dist-packages` vs `/install` — test in Phase 3
2. `frontend/nginx/nginx.conf` final path must match container directory layout
3. `/api/pushup_data_stream` rename: pick canonical name (`/api/exercise_data_stream`?) in Phase 1, update nginx config in Phase 3 to match
4. `CameraService` session_id source — `current_user.id` requires `@login_required` on streaming endpoints (currently missing — gate in Phase 2)
5. MongoDB aggregation queries for activity rings — design in Phase 4 if rings are in scope, otherwise defer

---

## Confidence Assessment

| Area | Confidence | Notes |
|---|---|---|
| Stack versions | HIGH | Verified on npm + pip 2026-05-19 |
| Frontend feature patterns | HIGH | shadcn/ui, Recharts, Framer Motion via Context7 |
| Architecture patterns | HIGH | gunicorn, nginx, Flask, TF Hub via Context7 official docs |
| gunicorn worker model | HIGH | gthread vs gevent settled; OpenCV C extension behavior is determinative |
| Dockerfile structure | MEDIUM | Multi-stage is standard; dist-packages copy path should be integration-tested |
| nginx streaming config | HIGH | Verified via Context7 nginx docs |
| Pitfalls | HIGH | Direct codebase reads + library docs |
| macOS Docker camera constraint | HIGH | Documented Docker Desktop limitation |

---

*Last updated: 2026-05-19*
