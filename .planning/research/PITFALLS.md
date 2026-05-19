# Pitfalls Research

**Domain:** Flask + TensorFlow real-time CV app — UI migration, security hardening, containerization
**Researched:** 2026-05-19
**Confidence:** HIGH (codebase read directly; library docs verified via Context7 and official sources)

---

## Critical Pitfalls

### Pitfall 1: Tailwind v4 Utility Renames Break Existing Shadcn Component Styles

**What goes wrong:**
Tailwind v4 (the version shadcn/ui now targets) silently renames utilities: `shadow-sm` → `shadow-xs`, `rounded-sm` → `rounded-xs`, `ring` (3px) → `ring-3`, `outline-none` → `outline-hidden`. Any shadcn component that ships with these old class names in your copied source files will render with no shadow, no rounded corners, or a broken focus ring — visually incomplete but no console error. During an incremental migration, pages using old plain-CSS `*.css` files alongside Tailwind will have specificity conflicts where `.home-card { border-radius: 8px }` beats `rounded-xl` because the old CSS is loaded after Tailwind's base layer.

**Why it happens:**
The shadcn CLI copies component source files into `src/components/ui/`. If you initialized with Tailwind v3 and then upgraded to v4 (or ran `npx shadcn@latest add` after upgrading), the component files may reference old utility names. Tailwind v4's `@import "tailwindcss"` replaces the old three-directive setup; projects that update without running `npx @tailwindcss/upgrade` will have a broken config. The existing per-page CSS files (`dashboard.css`, `home.css`, `login.css`, etc.) are in a global scope with no encapsulation, so any class name collision with Tailwind utilities becomes a specificity war.

**How to avoid:**
1. Run `npx @tailwindcss/upgrade` as the first step of the UI phase — do not hand-edit the config.
2. Purge all per-page `.css` files (the 7 files in `frontend/src/pages/`) in the same commit that adds Tailwind. Do not leave them in place "temporarily" — even one surviving `*.css` import will fight Tailwind.
3. Replace `@tailwind base/components/utilities` with `@import "tailwindcss"` in `index.css`. Keep only CSS variable definitions and the `@theme inline` block in `globals.css`.
4. Verify: After replacing each page's CSS, run `npx vite build` and check for any `shadow-sm` / `rounded-sm` in the output — if they appear in non-shadcn code, they are probably renames that slipped through.

**Warning signs:**
- Cards appear flat (no shadow) or have square corners despite `rounded-xl` in JSX.
- Focus rings are invisible or the wrong color.
- `npx vite build` produces no errors but the visual output looks broken in the browser.
- Running `grep -r "shadow-sm\|rounded-sm\|outline-none\|ring\b" frontend/src/components/ui/` returns results in shadcn component files.

**Phase to address:** UI Migration phase — first task before any component is touched.

---

### Pitfall 2: Dark-Mode-First Means `.dark` Class Must Be on `<html>` Before First Paint

**What goes wrong:**
If the shadcn `ThemeProvider` writes the `dark` class to `document.documentElement` inside a `useEffect`, there is a frame between initial render and the effect running where the page renders in light mode. On a dark-mode-primary app this produces a white flash on every hard reload. With the default `defaultTheme = "system"` the flash is always present on macOS where `prefers-color-scheme: dark` is common.

**Why it happens:**
React `useEffect` runs after the DOM has painted. Reading `localStorage` and calling `root.classList.add("dark")` inside it is always one frame late. The shadcn Vite dark-mode example (verified in Context7 docs) uses exactly this pattern — it is the officially recommended approach for SPAs, but it does not prevent flash.

**How to avoid:**
Set `defaultTheme="dark"` on `ThemeProvider` so the SSR-equivalent initial render uses dark. Additionally, add an inline script to `index.html` that reads localStorage and sets the class synchronously before React hydrates:

```html
<!-- index.html, inside <head>, before any stylesheet -->
<script>
  (function() {
    var stored = localStorage.getItem('vite-ui-theme');
    var dark = stored === 'dark' || (!stored && true); // default to dark
    if (dark) document.documentElement.classList.add('dark');
  })();
</script>
```

Set `SESSION_COOKIE_SAMESITE` and ensure shadcn CSS variables define `.dark` values for all custom colors — specifically the project's violet `#6c3bee`, dark teal `#2d4849`, and muted red `#7D3C3C` must have explicit dark-mode overrides or they will be inherited as light-mode accent tokens that look washed-out on dark backgrounds.

**Warning signs:**
- White/light flash on browser refresh visible at normal browsing speed.
- Any element with `text-white` that looks readable but has a low-contrast ratio when measured — indicates the dark background variable is not set for that component.
- Running `localStorage.removeItem('vite-ui-theme')` and refreshing renders light mode instead of dark.

**Phase to address:** UI Migration phase — set up `ThemeProvider` with dark default as the scaffold before migrating any page.

---

### Pitfall 3: Shadcn Component Install Bloat via `npx shadcn add` Kitchen-Sink Pattern

**What goes wrong:**
Running `npx shadcn@latest add` for each component adds Radix UI primitives as peer dependencies. Some components have heavyweight transitive deps: `cmdk` for Command, `react-day-picker` for Calendar/DatePicker, `vaul` for Drawer, `embla-carousel-react` for Carousel. Installing 20+ components to have them "available" rather than "used" adds 50-200 kB to the JS bundle, and each Radix primitive is a separate `@radix-ui/react-*` package.

**Why it happens:**
shadcn installs components by copying source files and their Radix dependencies into `node_modules`. Unlike a tree-shakeable design system, each `add` command runs `npm install` for the specific Radix package. Vite will tree-shake unused exports within a package but cannot eliminate entire packages if they are imported anywhere. The Dashboard page for this app (live video + rep counter + grade ring) needs perhaps 6 components: Card, Button, Badge, Progress, Dialog, Select. Running `add` for anything beyond that is premature.

**How to avoid:**
Install components lazily: only `add` a component when a page actually needs it. For this project, start with the minimal Dashboard set: `npx shadcn@latest add card button badge progress`. Add Dialog and Sheet only when the workout logger redesign begins. Never run `npx shadcn@latest add --all`. Verify bundle size after each phase with `npx vite build --mode production` and inspect `dist/assets/*.js` sizes.

**Warning signs:**
- `node_modules/@radix-ui/` contains more than 10 subdirectories when only 3-4 components are actually rendered.
- `npx vite-bundle-visualizer` shows large chunks from `cmdk` or `embla-carousel-react` that no rendered page uses.
- `package.json` `dependencies` has `react-day-picker`, `vaul`, or `embla-carousel-react` but no component uses them visually.

**Phase to address:** UI Migration phase — enforce an allow-list of needed components at the start of each page redesign.

---

### Pitfall 4: Over-Glassmorphism and White-on-Dark Contrast Failure (Apple Fitness Aesthetic)

**What goes wrong:**
The Apple Fitness aesthetic gets cargo-culted as: every card has `backdrop-blur + bg-white/10`, white text on near-black, and a ring/glow animation on every metric. The result is unreadable under WCAG AA contrast (requires 4.5:1 for normal text). A `bg-white/10` card with `text-white` on a `bg-gray-900` background gives approximately 2.8:1 contrast — failing AA. For a webcam overlay app where the user is looking at their body form while reading a rep counter, low contrast is a functional problem, not just aesthetic.

**Why it happens:**
Apple's own Fitness app uses glassmorphism sparingly and only on UI chrome laid over dark video content. Developers copy the look but miss that Apple uses strong foreground opacity (`text-white` on near-opaque frosted panels) and never stacks glass on glass. The project's existing accent colors (violet `#6c3bee` on dark background) are already ~3.5:1 — acceptable for large decorative text but insufficient for body copy.

**How to avoid:**
Apply the 60/30/10 rule: 60% neutral dark surface (`bg-zinc-900` or equivalent), 30% slightly elevated surface for cards (`bg-zinc-800`), 10% accent (violet/teal/red). Use glassmorphism only on the video overlay badge (rep counter floating over MJPEG), not on the main content cards. For all text rendering: white (`text-white`, `text-zinc-50`) on `bg-zinc-800` gives 14:1 — always safe. Use `text-zinc-400` for secondary labels. Run `npx axe-core` or browser DevTools accessibility audit before each phase ships.

**Warning signs:**
- Any `bg-white/5`, `bg-white/10`, or `bg-white/20` class on a card that also renders body text.
- Gradient text effects (`bg-clip-text text-transparent`) on text smaller than 24px — these fail all contrast checks.
- Chrome DevTools Accessibility audit reports any contrast errors on the Dashboard page.

**Phase to address:** UI Migration phase — enforce contrast in design tokens, not per-component.

---

### Pitfall 5: Gunicorn Sync Workers Block on MJPEG and SSE Long-Lived Connections

**What goes wrong:**
The existing `/api/video_feed` returns a `multipart/x-mixed-replace` MJPEG stream — a long-lived HTTP response that never closes. The `/api/pushup_data_stream` is an SSE endpoint that loops indefinitely. When deployed with gunicorn's default sync worker class, each worker process is blocked for the entire duration of one of these connections. With `--workers 2` (the typical small-app setting), two simultaneous MJPEG connections exhaust all workers. The third request — including login, mongo writes, or health check — hangs until a connection drops.

**Why it happens:**
WSGI (what Flask uses) is synchronous by design. The default gunicorn `sync` worker class serves one request per worker until that request completes. An MJPEG stream never completes. The `gthread` worker class allocates per-request threads within a process; `gevent` uses greenlets for cooperative I/O. Either handles long-lived connections without blocking other routes. The existing code uses `stream_with_context` for SSE but this does nothing about the worker model — it only ensures Flask's request context is available inside the generator.

**How to avoid:**
In the Dockerfile `CMD`, use `gevent` worker class. Install `gevent` as a pip dependency. The gunicorn invocation should be:

```bash
gunicorn run:app \
  --worker-class gevent \
  --workers 1 \
  --worker-connections 100 \
  --bind 0.0.0.0:5000 \
  --timeout 120
```

Use `--workers 1` with gevent (not `--workers 4`) — multiple gevent workers each open the camera device independently, which is the global-cam bug at the OS level. For this single-user app, one gevent worker with 100 connections is correct. Healthcheck probes must be short-lived (`/api/ping`); never point healthcheck at `/api/video_feed`.

**Warning signs:**
- `ab -n 3 -c 3 http://localhost:5000/api/video_feed` hangs the third connection indefinitely (tests this in dev before Docker).
- Gunicorn logs show `[CRITICAL] WORKER TIMEOUT` for the video or SSE endpoint.
- POST requests to `/api/mongowrite` time out while a video stream is active.
- `gunicorn --workers 4` in `CMD` with default sync class (the naive Dockerfile pattern).

**Phase to address:** Containerization phase — set worker class in Dockerfile `CMD` before any integration test.

---

### Pitfall 6: TensorFlow Docker Image Size Explosion (>2 GB with Naive Base Image)

**What goes wrong:**
Using `tensorflow/tensorflow:2.19.0` as the base image produces a final image of 2.0-2.5 GB before adding OpenCV, Flask, or any app code. The TF GPU base image is 4+ GB. The Conda `environment.yml` for this project resolves 150+ packages including Qt, GTK, ffmpeg, OpenH264, GStreamer, and full BLAS — none of which are needed at runtime in a headless server. Building with `conda env create -f environment.yml` inside Docker will produce a layer of ~2.5 GB just for the environment, and the full image will exceed 3 GB.

**Why it happens:**
The `environment.yml` was generated for a macOS ARM dev machine (all `hca03da5` build tags confirm Apple Silicon). It includes GUI packages (Qt5, GTK, Cairo, Pango) and multimedia codec chains that OpenCV uses for display on a desktop. Docker server-side OpenCV is headless (`cv2.imencode` works, `cv2.imshow` does not). TF Hub itself is ~150 MB of Python package; the actual MoveNet model SavedFormat directory is ~3.5 MB. The base image should be `python:3.10-slim`, not a TF or Conda distribution image.

**How to avoid:**
Multi-stage build with `pip` only (not Conda) in the final stage. Use `micromamba` in a builder stage only to install TF/OpenCV into a prefix, then copy the prefix into a `python:3.10-slim` final stage. The critical dependency list for runtime is: `tensorflow-cpu==2.19.0`, `tensorflow-hub==0.16.1`, `opencv-python-headless` (not `opencv-python` — drops Qt/GUI), `flask`, `flask-login`, `flask-bcrypt`, `pymongo`, `gunicorn`, `gevent`, `pydantic`, `python-dotenv`. Target image size: 800 MB-1.1 GB with `tensorflow-cpu`.

```dockerfile
# Stage 1: builder (installs heavy deps)
FROM python:3.10-slim AS builder
RUN pip install --no-cache-dir --target=/install \
    tensorflow-cpu==2.19.0 \
    tensorflow-hub==0.16.1 \
    opencv-python-headless \
    flask flask-login flask-bcrypt pymongo \
    gunicorn gevent pydantic python-dotenv certifi

# Stage 2: runtime
FROM python:3.10-slim
COPY --from=builder /install /usr/local/lib/python3.10/site-packages
COPY backend/ /app/
WORKDIR /app
```

**Warning signs:**
- `docker build` layer for `pip install tensorflow` exceeds 900 MB.
- `docker images` shows the final image over 2 GB.
- Using `opencv-python` (with GUI) instead of `opencv-python-headless` in requirements — this pulls in Qt display dependencies, adding ~200 MB.
- Base image is `tensorflow/tensorflow:*` or `continuumio/miniconda3`.
- `environment.yml` copied into the Docker build context and executed with `conda env create`.

**Phase to address:** Containerization phase — establish base image choice and requirements.txt before writing any app-layer Docker instructions.

---

### Pitfall 7: Webcam Access From Inside a Container — Explicit Answer

**What goes wrong:**
The webcam (`cv2.VideoCapture(0)`) accesses `/dev/video0` (Linux) or the macOS camera device via AVFoundation. Docker containers on macOS cannot access the host's camera at all — macOS does not expose camera devices as `/dev/video*` nodes that can be passed through with `--device`. On Linux hosts, `--device /dev/video0:/dev/video0` works with some restrictions but requires the container process to have access to the device group, and Docker Desktop (the common macOS/Windows dev setup) still does not forward camera devices to containers.

**The explicit answer: webcam does not work inside a container in the target dev environment (macOS) and should not work in prod (server has no webcam). This is by design.**

The architecture that works: the MJPEG stream (`/api/video_feed`) and SSE stream (`/api/pushup_data_stream`) run from a non-containerized Flask dev server during active development of the CV pipeline. The container is for deployment, where the user's browser provides the webcam to the React frontend, and the frontend sends frames to the backend — OR the existing architecture (Flask opens its own camera) is accepted as "runs outside container in dev, not available in prod container."

**How to avoid:**
Do not attempt `--device` flags in the `docker-compose.yml` or document this as a supported feature. The `docker-compose.yml` should include a `backend` service comment: "webcam-dependent endpoints require running outside Docker; all other endpoints work inside container." For the single-command bring-up deliverable, run backend on host with `flask run` and only containerize MongoDB + frontend (nginx) during the active development phase. The full-stack Docker compose is for a deployment target where webcam features are accessed via browser WebRTC → backend frame relay, which is out of scope for this milestone.

**Warning signs:**
- `docker-compose.yml` includes `devices:` block for `/dev/video0`.
- Backend container crashes with `cv2.error: (-215:Assertion failed) !_src.empty()` immediately — the camera index returned a null capture.
- `docker compose up` documentation implies the full pose estimation pipeline works containerized.

**Phase to address:** Containerization phase — document the constraint in `docker-compose.yml` comments and `.env.example`, do not attempt to fix it.

---

### Pitfall 8: Global Mutable Camera State Silently Breaks With Gunicorn Multiple Workers

**What goes wrong:**
`backend/app/routes.py` lines 10-11 use `global cam` and `global exercise`. With gunicorn spawning multiple worker processes (even 2), each worker has its own copy of these module-level globals. Worker A opens the camera on request 1 (`cam = Camera(0, exercise)`). Worker B receives request 2 and `cam` is still `None` in its process — it opens the camera again, fighting Worker A for `/dev/video0`. The OS camera lock means one worker gets the device and the other gets `ret=False` on every `cap.read()`, producing a black MJPEG stream. No exception is raised; the user sees a black video feed with no error.

**Why it happens:**
Flask's development server is single-process, so globals work fine there. The refactor to gunicorn immediately breaks the assumption. The existing code has no synchronization, no app-context registry, and no camera service abstraction. This is the exact bug CONCERNS.md identifies — but it only manifests when gunicorn is introduced in the containerization phase, long after the refactor phase.

**How to avoid:**
The service-layer refactor (workstream 2) must replace `global cam` with a process-local registry keyed by session or with an explicit single-camera architecture (`workers=1` for gunicorn enforced at the Dockerfile CMD level). Even with `workers=1 gevent`, the camera must be released and re-acquired on each `/api/video_feed` request if the previous connection dropped. Use an `atexit` handler to release `cam.cap` on gunicorn worker shutdown:

```python
import atexit

def release_camera():
    global cam
    if cam is not None:
        cam.cap.release()
        cam = None

atexit.register(release_camera)
```

This must happen in the refactor phase. If it is deferred to the Docker phase, testing the container will immediately surface this bug and require a context switch back into the refactor work.

**Warning signs:**
- Black video feed with no HTTP error when two browser tabs open `/api/video_feed` simultaneously.
- Gunicorn logs show two workers both logging "Successfully connected to MongoDB" (confirms multiple workers exist) while video feed is broken.
- Restarting the container recovers the video feed (confirms stale camera handle from previous worker).

**Phase to address:** Security/Refactor phase — must be fixed before Docker phase introduces gunicorn.

---

### Pitfall 9: Flask + Pydantic Validation — ValidationError Is Not an HTTPException

**What goes wrong:**
Flask does not know about Pydantic's `ValidationError`. If you call `LoginRequest(**request.get_json())` in a route and the body is malformed, Pydantic raises `pydantic.ValidationError` — a Python exception, not an HTTP 422. Flask's default exception handler catches it as an unhandled exception and returns a 500 with a full Python traceback in the response body (especially dangerous while `DEBUG=True` remains set). This is worse than no validation: you now have structured validation but the error surface leaks more information.

**Why it happens:**
FastAPI has built-in Pydantic integration that auto-converts `ValidationError` to 422 HTTP responses. Flask does not. Every Flask+Pydantic integration requires explicit error handling. The pattern is not complex, but it is easy to forget — particularly when adding validation to the first endpoint and testing with valid data only.

**How to avoid:**
Register a global Flask error handler for `ValidationError` before the first route is protected:

```python
from pydantic import ValidationError
from flask import jsonify

@app.errorhandler(ValidationError)
def handle_pydantic_error(e):
    return jsonify({"errors": e.errors(include_url=False)}), 422
```

Alternatively, use a decorator per route:

```python
def validate_body(model):
    from functools import wraps
    def decorator(f):
        @wraps(f)
        def wrapper(*args, **kwargs):
            try:
                data = model.model_validate(request.get_json() or {})
            except ValidationError as e:
                return jsonify({"errors": e.errors(include_url=False)}), 422
            return f(data, *args, **kwargs)
        return wrapper
    return decorator
```

Do not expose raw `e.errors()` with `include_url=True` in production — the `url` field contains pydantic.dev links that hint at field types.

**Warning signs:**
- `curl -X POST /api/auth/register -d '{}'` returns HTTP 500 instead of HTTP 422.
- Flask logs show `pydantic.ValidationError` in traceback.
- The `DEBUG=True` hardcode (CONCERNS.md item) is still present when validation is added — the traceback includes full field values from the failing model.

**Phase to address:** Security/Refactor phase — fix `DEBUG` first (it is a one-liner), then add Pydantic, then register the error handler.

---

### Pitfall 10: SameSite=Lax Breaks the Session Cookie for Cross-Origin Dev Setup

**What goes wrong:**
In the development setup, the React frontend runs on `localhost:5173` (Vite) and the Flask backend runs on `localhost:5000`. When the browser sends a login request from port 5173 to port 5000, this is treated as cross-origin (different port = different origin in cookie semantics). With `SESSION_COOKIE_SAMESITE = 'Lax'`, the session cookie IS sent for top-level cross-origin navigations and cross-origin `GET` requests, but Flask-Login's `@login_required` protection relies on the session cookie being present on `GET /api/auth/check`. In practice `SameSite=Lax` works for this setup because Vite proxies are the correct tool — but the common mistake is setting `SameSite=Strict` thinking it is "more secure."

**The actual pitfall**: Setting `SESSION_COOKIE_SAMESITE = 'Strict'` causes the session cookie to not be sent on any cross-origin request, including Vite dev proxy calls that originate from the SPA origin. The user logs in successfully but every subsequent authenticated API call returns 401 because the cookie is not forwarded.

**How to avoid:**
Use `SameSite=Lax` in development and production. `Lax` prevents CSRF for state-changing requests (POST/DELETE) while allowing cross-origin reads. The CORS wildcard fix (workstream 2) replaces the missing CSRF protection for POST endpoints. Never use `SameSite=None` without also setting `Secure=True` (browsers reject `SameSite=None; Secure=False`). Use the Vite dev proxy to avoid any cross-origin issues in local dev:

```typescript
// vite.config.ts
export default defineConfig({
  server: {
    proxy: {
      '/api': 'http://localhost:5000'
    }
  }
})
```

With a proxy, the browser sees all requests on the same origin — CORS headers and `SameSite` become irrelevant in dev.

For production: `SESSION_COOKIE_SECURE = True` must be set when served over HTTPS. The current code has it commented out. It must remain `False` in local dev (HTTP) and be set via environment variable, not hardcoded:

```python
SESSION_COOKIE_SECURE = os.getenv('FLASK_ENV') == 'production'
```

**Warning signs:**
- Login POST returns 200 but `GET /api/auth/check` immediately returns 401 after login.
- Browser DevTools Application → Cookies shows the session cookie exists but `SameSite=Strict` is visible.
- Adding `credentials: 'include'` to fetch calls does not fix the problem (it is not a CORS issue, it is a SameSite issue).

**Phase to address:** Security/Refactor phase — uncomment and configure all three cookie flags together, not piecemeal.

---

### Pitfall 11: MoveNet Baked Into Image But Model Load Fails Due to TF Hub Cache Path

**What goes wrong:**
The plan is to download MoveNet weights into the image at build time and load them from a local path at runtime. `hub.load("https://tfhub.dev/google/movenet/singlepose/lightning/4")` uses a TF Hub cache. If `TFHUB_CACHE_DIR` is not set, TF Hub defaults to a temp directory that is not preserved across container restarts. Even if the model is baked into the image at `/app/models/movenet`, calling `hub.load("https://...")` at runtime will re-download the model unless the cache path is explicitly pointed at the baked-in directory.

**Why it happens:**
`tensorflow_hub.load()` with an HTTPS URL always checks the cache first, but the cache key is the URL hash, and the cache directory must exist and contain the correct structure. Developers bake the model in but forget to set `TFHUB_CACHE_DIR` as an environment variable in the Dockerfile, so the runtime load still fetches from the network.

**How to avoid:**
In the Dockerfile, download the model into a fixed path and set `TFHUB_CACHE_DIR`:

```dockerfile
# In the builder stage or as a separate RUN step
ENV TFHUB_CACHE_DIR=/app/models
RUN python -c "import tensorflow_hub as hub; hub.load('https://tfhub.dev/google/movenet/singlepose/lightning/4')"
```

This bakes the model into the image at `/app/models` and `TFHUB_CACHE_DIR=/app/models` tells the runtime to use that path. The cache directory structure TF Hub creates is deterministic. Verify: `RUN ls /app/models` in the Dockerfile should show the model directory.

**Warning signs:**
- Container startup logs show `Downloading model from tfhub.dev` (confirms runtime download despite baked-in model).
- Container has no network access (prod environment) and crashes with `ConnectionError` on `Perceiver.__init__()`.
- `docker inspect <image>` shows no `/app/models` directory in the image layers.
- `TFHUB_CACHE_DIR` is not set in the `Dockerfile` `ENV` instructions.

**Phase to address:** Containerization phase — bake model in the same RUN layer as the pip install to maximize cache reuse.

---

### Pitfall 12: MongoDB Data Loss When Docker Compose Volume Is Not Named

**What goes wrong:**
`docker compose down` followed by `docker compose up` wipes all workout logs and user accounts if the MongoDB container uses an anonymous volume (`/data/db` without a named volume). The `docker compose down -v` flag explicitly removes named volumes too — but anonymous volumes are removed by plain `docker compose down` when using certain compose versions. For a local dev setup where real workouts are logged, losing the database resets user state completely.

**Why it happens:**
The natural first draft of a `docker-compose.yml` for MongoDB writes:
```yaml
volumes:
  - /data/db
```
This creates an anonymous volume tied to the container ID. When the container is recreated (image rebuild, version bump), the old volume is orphaned. Named volumes (`mongo_data:/data/db` with a top-level `volumes:` declaration) survive container recreation.

**How to avoid:**
```yaml
services:
  mongodb:
    image: mongo:7
    volumes:
      - mongo_data:/data/db
    healthcheck:
      test: ["CMD", "mongosh", "--eval", "db.adminCommand('ping')"]
      interval: 10s
      retries: 5

volumes:
  mongo_data:  # explicitly named — survives compose down
```

Never run `docker compose down -v` during development. Document this in `README` and `.env.example`.

**Warning signs:**
- `docker compose down && docker compose up` results in empty workout list.
- `docker volume ls` shows volumes with random hex names (anonymous) instead of `form-fitness_mongo_data`.
- `docker-compose.yml` has `volumes: ["/data/db"]` (shorthand anonymous) or no `volumes` declaration on the MongoDB service.

**Phase to address:** Containerization phase — name the volume in the first draft of `docker-compose.yml`.

---

### Pitfall 13: Service-Layer Overengineering for a Single-User App

**What goes wrong:**
Adding abstract base classes, repository pattern, dependency injection containers, and interface segregation to a codebase used by one person is gold-plating that takes 3x longer than the useful refactor. The specific risk for this project: creating a `CameraServiceInterface`, `ICameraRepository`, and factory pattern for what is fundamentally "open camera, read frames, close camera." The camera logic is ~80 lines of code in `camera.py` and `routes.py`. Wrapping it in three abstraction layers makes the bug surface larger, not smaller.

**Why it happens:**
The requirement says "Refactor backend into clean service layers." Developers with enterprise background interpret this as full DDD/hexagonal architecture. The actual need is: (a) no module-level globals, (b) camera lifecycle managed in one place, (c) auth / workout / camera concerns separated into different modules (not different abstraction layers).

**How to avoid:**
The correct scope is three plain Python modules with no abstract base classes:
- `services/camera_service.py` — holds the `Camera` instance in an `_app_state` dict keyed by worker PID, handles open/close/release
- `services/auth_service.py` — bcrypt, user lookup, session logic extracted from routes
- `services/workout_service.py` — MongoDB CRUD extracted from routes

No abstract base classes. No dependency injection framework. No `__init__` factory pattern beyond Flask's existing `create_app`. Total new code: ~200 lines. The test for "right-sized": each route handler should be under 15 lines and read like English.

**Warning signs:**
- A service file imports `abc.ABC` or `abc.abstractmethod`.
- A service file is longer than 150 lines.
- Adding a new endpoint requires modifying 5 files (interface + concrete class + factory + DI config + route).
- The refactor takes more than 2 days for a 3-endpoint service.

**Phase to address:** Security/Refactor phase — budget maximum 3 new files for service layer.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Leave per-page `.css` files during incremental Tailwind migration | Faster per-page | Specificity wars on every component, Tailwind utilities silently overridden | Never — remove in one commit |
| Use `DEBUG=True` with Pydantic validation | No config change needed | Full stack traces + field values in HTTP 422 responses | Never in any container or shared environment |
| `CORS(app, supports_credentials=True)` with no `origins=` | Zero config | Any domain can make credentialed requests; browser CORS does not protect server-to-server calls | Never — 10-second fix |
| gunicorn `sync` workers for MJPEG/SSE | Default, no extra deps | All workers blocked by long-lived streams; app hangs for other requests | Never when streaming routes are exposed |
| `tensorflow/tensorflow` base image | No pip install needed | 2+ GB image, includes GPU drivers, CUDA toolchain, irrelevant for CPU-only MoveNet | Never for CPU-only inference |
| Anonymous MongoDB volumes in compose | No yaml boilerplate | Data wiped on `docker compose down` | Only for truly ephemeral test DBs |
| Module-level `global cam` in gunicorn | Works in Flask dev server | Race condition for camera device across workers; black video with no error | Only with `workers=1` and an explicit comment explaining why |

---

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| Pydantic + Flask | `ValidationError` bubbles as 500 | Register `@app.errorhandler(ValidationError)` returning 422 before first use |
| TF Hub + Docker | Model re-downloaded at runtime despite baking | Set `TFHUB_CACHE_DIR=/app/models` in Dockerfile ENV and bake model in that path |
| shadcn + existing CSS | Old `.css` files override Tailwind utilities | Delete all per-page CSS files in the same commit as Tailwind initialization |
| Flask-Login + Vite dev proxy | SameSite=Strict blocks session cookies | Use `SameSite=Lax`; add Vite proxy config for `/api` |
| gunicorn + MJPEG/SSE | Default sync workers block on streams | `--worker-class gevent --workers 1` in Dockerfile CMD |
| OpenCV + Docker headless | `opencv-python` pulls Qt/GUI (~200 MB) | Use `opencv-python-headless` — identical API, no display deps |
| MongoDB + compose | Anonymous volumes lost on `compose down` | Named volume in `volumes:` section of compose file |
| Tailwind v4 + shadcn | Old utility names (`shadow-sm`) in copied components | Run `npx @tailwindcss/upgrade` before any component add |

---

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Double MoveNet inference per frame (pushups) | 2x CPU usage during pushup sessions | Remove redundant `perceiver.detect()` call in `update_reps()` | Every pushup session — it is already broken |
| Full-rate MoveNet inference (no FPS cap) | CPU pegged at 100% during any workout | Skip inference on frames where `(time.time() - last_inference) < 0.066` (15 FPS cap) | Any session on low-end hardware |
| SSE stream polling when camera is None | Flood of error SSE events to client | Add backoff: `time.sleep(5)` when `cam is None`, `time.sleep(0.1)` when active | Immediately on every page load that opens the data stream without starting camera first |
| TF Hub model cold download | 10-30 second startup delay; fails offline | Bake model into Docker image with `TFHUB_CACHE_DIR` | First cold container start in any environment without internet |
| Vite dev bundle with all shadcn installed | 500ms+ HMR updates, slow initial load | Install components per-page only; run bundle visualizer after UI phase | When 20+ Radix packages are installed |

---

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| `SECRET_KEY = None` allowed | Silent session disable — all Flask-Login sessions become unsigned and effectively unauthenticated | `assert os.getenv('SECRET_KEY'), "SECRET_KEY must be set"` at app startup in `config.py` |
| CORS wildcard + `supports_credentials=True` | Any origin can make credentialed requests; enables CSRF from arbitrary domains | `CORS(app, origins=["http://localhost:5173", "https://yourdomain.com"], supports_credentials=True)` |
| `DEBUG=True` hardcoded | Werkzeug interactive debugger in HTTP responses; full tracebacks expose internal paths and field values | `DEBUG = os.getenv('FLASK_DEBUG', 'false').lower() == 'true'` — default false |
| `/api/video_feed` unauthenticated | Any user can open a camera stream; in a shared-host deployment, leaks live video | Add `@login_required` decorator; Flask-Login returns 401 JSON instead of redirect if `login_manager.login_view` is not set for API blueprints |
| Session cookie missing `HTTPOnly` | XSS can steal session token via `document.cookie` | `SESSION_COOKIE_HTTPONLY = True` — always, no exceptions |
| Auth0 domain hardcoded in source | Leaks tenant domain in public repo; couples codebase to specific tenant | Remove `Auth0Provider` entirely (dead code); commit only after verifying no component calls `useAuth0()` |
| Pydantic `ValidationError` returning 500 | Stack trace in response exposes field names and internal model structure | Global `@app.errorhandler(ValidationError)` returning 422 |

---

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Glassmorphism on main content cards | Text unreadable at ambient light; fails WCAG AA | Reserve glassmorphism for video overlay badge only; use solid elevated surfaces for content |
| Excessive animation on rep counter | Distracting mid-exercise; triggers motion sensitivity | Animate counter number with a simple fade-in only; no bounce, spring, or scale-on-update |
| White flash on dark app reload | Jarring; looks broken | Inline `<script>` in `index.html` sets dark class before React renders |
| No protected route redirects | User lands on broken 401 state instead of login | Wrap routes with auth check; redirect to `/login` with `state: { from: location }` |
| Search filter not wired (`workouts.map` vs `filtered.map`) | User types in search, nothing filters — app appears broken | One-line fix: `{filtered.map(` on line 166 of `workoutlogger.tsx` |
| Apple Fitness ring/progress everywhere | Feels theme-kit, not designed | Use ring only for the main workout metric (reps progress toward goal); use plain `<progress>` or bar elsewhere |

---

## "Looks Done But Isn't" Checklist

- [ ] **Dark mode:** Looks dark in browser — verify `localStorage.removeItem('vite-ui-theme')` + refresh still shows dark (not a white flash).
- [ ] **Tailwind migration:** `npx vite build` succeeds — verify no per-page `.css` file is still imported in any `.tsx` file with `grep -r "\.css" frontend/src/pages/`.
- [ ] **Pydantic validation:** Endpoint accepts valid input — verify `curl -X POST /api/auth/register -d '{}'` returns 422, not 500.
- [ ] **Cookie flags:** Flask session logs in correctly — verify browser DevTools Application → Cookies shows `HttpOnly` checked and `SameSite=Lax`.
- [ ] **CORS hardening:** API responds to frontend — verify `curl -H "Origin: http://evil.com" http://localhost:5000/api/auth/check` returns no CORS headers (not `Access-Control-Allow-Origin: http://evil.com`).
- [ ] **Docker image:** `docker build` succeeds — verify `docker images form-fitness-backend` shows under 1.5 GB (not 2.5+ GB).
- [ ] **MoveNet baked in:** Container starts — verify startup logs do NOT contain "Downloading" or "tfhub.dev fetch".
- [ ] **Webcam in container:** `docker compose up` brings app up — verify the compose file comment explicitly states webcam requires running backend outside Docker; do not claim webcam works inside container.
- [ ] **gunicorn streaming:** App serves video — verify `curl localhost:5000/api/ping` responds in under 1 second while a browser has `/api/video_feed` open (confirms workers are not blocked).
- [ ] **MongoDB persistence:** Log a workout — verify `docker compose down && docker compose up` still shows the workout (not data wiped).
- [ ] **SECRET_KEY validation:** App starts with env var — verify starting with `SECRET_KEY=` unset raises an error at startup, not silently runs.

---

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Tailwind v3→v4 utility name breaks discovered mid-migration | MEDIUM | Run `npx @tailwindcss/upgrade` on current state; review diff; fix any non-upgraded shadcn component files manually |
| Per-page CSS specificity war discovered after partial migration | HIGH | Delete all remaining `.css` files in one commit; audit every component that was styled only by the old CSS and restyle with Tailwind |
| Docker image >2 GB in CI | MEDIUM | Switch to `python:3.10-slim` base; replace conda with pip; use `opencv-python-headless`; rebuild |
| Webcam not working in container (attempted and failed) | LOW | Accept architecture: backend runs on host for dev; remove `devices:` from compose; update docs |
| Global `cam` race condition discovered in Docker | MEDIUM | Set `--workers 1` as immediate fix; schedule proper camera service refactor in next iteration |
| MongoDB data wiped by compose down | LOW (data is dev) | Add named volume to compose; restore from MongoDB Atlas (still connected via env var) if Atlas backup exists |
| Pydantic ValidationError returning 500 in prod | HIGH (security) | Register errorhandler immediately; rotate sessions if any stack traces were served; ensure DEBUG=False |

---

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Tailwind v4 utility renames | UI Migration (first task) | `npx @tailwindcss/upgrade` completes with no manual fixes needed; `vite build` clean |
| Dark mode flash on reload | UI Migration (ThemeProvider setup) | Hard refresh shows dark immediately; no white flash at network throttle |
| Shadcn component install bloat | UI Migration (per-page component adds) | `package.json` has no unused Radix packages; bundle < 300 kB gzipped |
| Over-glassmorphism / contrast failure | UI Migration (design tokens) | Chrome accessibility audit: zero contrast errors on Dashboard page |
| Pydantic ValidationError → 500 | Security/Refactor | `curl` with empty body returns 422, not 500 |
| SameSite=Strict breaking session | Security/Refactor | Login + subsequent API call succeeds without `credentials: include` workaround |
| DEBUG=True with validation live | Security/Refactor (first fix) | `FLASK_DEBUG=false flask run` shows no traceback in HTTP responses |
| Global cam state with gunicorn | Security/Refactor | Must be fixed before Docker phase; tested with `gunicorn --workers 2` |
| Service-layer overengineering | Security/Refactor | Each route handler < 15 lines; zero `abc.ABC` imports in service files |
| gunicorn sync workers blocking | Containerization (Dockerfile CMD) | `ab -n 3 -c 3 /api/video_feed` does not hang; `/api/ping` responds under 1s |
| TF image size explosion | Containerization (base image selection) | Final image < 1.5 GB on `docker images` |
| Webcam in container (non-feature) | Containerization (architecture decision) | compose.yml has no `devices:` block; README documents constraint |
| TF Hub runtime re-download | Containerization (bake model) | Container startup logs show no "Downloading"; `TFHUB_CACHE_DIR` set in ENV |
| MongoDB data loss | Containerization (named volume) | `docker compose down && up` preserves workout data |

---

## Sources

- shadcn/ui theming and dark mode docs: https://ui.shadcn.com/docs/dark-mode/vite (verified via Context7 `/llmstxt/ui_shadcn_llms_txt`)
- Tailwind v4 upgrade guide breaking changes: https://tailwindcss.com/docs/upgrade-guide (verified via WebFetch)
- gunicorn worker class documentation: Context7 `/benoitc/gunicorn` — "Gunicorn Worker Types" snippet, streaming chat example
- Pydantic ValidationError handling: Context7 `/websites/pydantic_dev_validation` — model_validate patterns
- Codebase analysis: direct read of `backend/app/routes.py`, `backend/app/__init__.py`, `backend/config.py`, `frontend/src/main.tsx`, `backend/environment.yml`
- Concerns catalog: `.planning/codebase/CONCERNS.md` (direct read)

---
*Pitfalls research for: Flask + TF real-time CV app (UI migration + security hardening + Docker)*
*Researched: 2026-05-19*
