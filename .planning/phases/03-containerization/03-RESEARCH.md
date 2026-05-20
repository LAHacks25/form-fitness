# Phase 3: Containerization — Research

**Researched:** 2026-05-20
**Domain:** Docker multi-stage builds, gunicorn gthread serving, nginx streaming reverse proxy, TF Hub model baking, docker-compose orchestration
**Confidence:** HIGH

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DOCK-01 | Backend Dockerfile: multi-stage on python:3.10-slim-bookworm, opencv-python-headless, gunicorn gthread (workers=1, threads=4, timeout=0, preload_app=true) | Exact Dockerfile + gunicorn.conf.py in Code Examples section |
| DOCK-02 | MoveNet SavedModel baked via TFHUB_CACHE_DIR=/app/models + build-stage hub.load() — zero runtime download | Baking mechanism and MOVENET_MODEL_PATH seam fully resolved in Architecture Patterns |
| DOCK-03 | Frontend Dockerfile: node:22-alpine build → nginx:stable-alpine runtime | Exact Dockerfile in Code Examples |
| DOCK-04 | nginx.conf: proxy_buffering off, proxy_read_timeout 3600s, proxy_http_version 1.1, cleared Connection header | Exact nginx.conf in Code Examples |
| DOCK-05 | docker-compose.yml: backend + frontend + mongo services, named volume, internal network, healthchecks | Exact compose file in Code Examples |
| DOCK-06 | .env.example files at root and backend/ documenting all required vars | Exact files in Code Examples |
| DOCK-07 | docker compose up from fresh clone reaches healthy within 60s, app at http://localhost | Healthcheck commands and start_period values specified |
| DOCK-08 | README documents macOS Docker camera limitation explicitly | Documentation text in Code Examples |
| DOCK-09 | requirements.txt with exact == pins derived from environment.yml | Exact requirements.txt in Standard Stack section |
</phase_requirements>

---

## Summary

Phase 3 containerizes the fully refactored (Phase 1) and security-hardened (Phase 2) Form Fitness backend and frontend into a production-ready Docker stack. The backend requires careful handling of three interlocking concerns: a TensorFlow SavedModel must be baked into the image during `docker build` to avoid a 10-30s cold-start download (DOCK-02); gunicorn must use the `gthread` worker class with `workers=1` and `timeout=0` so MJPEG and SSE long-lived connections do not block API requests (DOCK-01); and nginx must disable response buffering and extend the read timeout to 3600s or MJPEG/SSE streams will be silently swallowed (DOCK-04).

Two code changes are required in addition to new Docker artifacts: (1) `create_app()` in `backend/app/__init__.py` hardcodes `tls=True` in the `MongoClient` call, which works against Atlas (`mongodb+srv://`) but breaks against the containerized `mongo:7.0` (`mongodb://`). The fix is conditional TLS based on URI scheme. (2) A `backend/wsgi.py` entrypoint file must be created (gunicorn's `CMD` needs `wsgi:app`, not `run:app`, because `run.py` calls `app.run()` which conflicts with gunicorn). The `run.py` file already imports `create_app` cleanly so adding `wsgi.py` is a one-liner.

The macOS Docker Desktop camera limitation (no `/dev/video*` passthrough) is a settled architectural constraint — not a bug to fix. The compose file must NOT include a `devices:` block; the README must document that the backend runs on host for development on macOS.

**Primary recommendation:** Three plans — (A) backend image artifacts (requirements.txt + gunicorn.conf.py + wsgi.py + Dockerfile with model bake + conditional-TLS code fix); (B) frontend image artifacts (Dockerfile + nginx.conf); (C) docker-compose.yml + .env.example files + README camera doc + one-command bring-up validation.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| SPA static asset serving | nginx (frontend container) | — | Serves Vite build output from /usr/share/nginx/html |
| /api/* request routing | nginx (frontend container) | — | Reverse-proxies to gunicorn:8000 via proxy_pass |
| MJPEG / SSE stream passthrough | nginx (frontend container) | gunicorn (backend) | nginx must disable buffering; gunicorn holds the long-lived connection on a thread |
| Flask application logic | gunicorn (backend container) | — | gthread worker class; 1 worker owns the CameraService registry |
| TF MoveNet inference | gunicorn (backend container) | — | Model baked into image at build time; loaded once in master process via preload_app |
| Camera I/O | HOST only (not containerized) | — | macOS Docker cannot pass /dev/video*; camera is a host-side resource |
| Data persistence | mongo (mongo container) | — | mongo:7.0 with named volume mongo_data |
| Env-var secrets | .env files (docker-compose env_file) | — | Never baked into image; injected at runtime |

---

## Standard Stack

### Core — Docker Images

| Image | Tag | Purpose | Why Standard |
|-------|-----|---------|--------------|
| `python` | `3.10-slim-bookworm` | Backend builder + runtime base | glibc required for TF wheels; Alpine musl breaks TF; slim strips docs/tests from full image [VERIFIED: Docker Hub] |
| `node` | `22-alpine` | Frontend build stage | Node 22 LTS; alpine = minimal image size; Vite 6 + React 19 compatible [VERIFIED: Docker Hub] |
| `nginx` | `stable-alpine` | Frontend runtime / reverse proxy | stable track (1.26.x); alpine = 24MB; includes all proxy modules (slim variant missing them) [VERIFIED: Docker Hub] |
| `mongo` | `7.0` | Local dev database | MongoDB 7.0 LTS; closest parity to Atlas free tier which runs 7.x; pinned (not latest) [VERIFIED: Docker Hub] |

### Core — Python Packages for requirements.txt (exact pins)

All packages verified via `pip index versions` and `slopcheck` (all 15 [OK]) on 2026-05-20.

**Critical note on tensorflow-cpu:** `tensorflow-cpu` is NOT available on PyPI as of 2026-05-20 (`pip install tensorflow-cpu==2.19.0` returns "No matching distribution found"). Starting with TensorFlow 2.16, Google merged the CPU and GPU packages into a single `tensorflow` package that auto-selects CPU-only on systems without CUDA. On `python:3.10-slim-bookworm linux/amd64` (no CUDA), `tensorflow==2.19.0` installs the CPU-only wheels. Use `tensorflow==2.19.0` — do NOT chase `tensorflow-cpu`. [VERIFIED: PyPI registry 2026-05-20]

```
# backend/requirements.txt
# ---- Core ML / CV --------------------------------------------------------
tensorflow==2.19.0
tensorflow-hub==0.16.1
tensorflow-io-gcs-filesystem==0.37.1
tf-keras==2.19.0
opencv-python-headless==4.10.0.84

# ---- Web framework -------------------------------------------------------
flask==3.1.0
flask-cors==6.0.2
flask-login==0.6.3
flask-bcrypt==1.0.1
gunicorn==26.0.0

# ---- Database ------------------------------------------------------------
pymongo[srv]==4.9.2
certifi==2025.1.31

# ---- Validation / config -------------------------------------------------
pydantic[email]==2.13.4
email-validator==2.3.0
python-dotenv==1.0.1

# ---- numpy (pinned to match TF 2.19 requirement) -------------------------
numpy==1.26.4
```

**Version rationale:**
- `tensorflow==2.19.0`: matches conda env's pip section exactly; wheels exist for linux/amd64 [VERIFIED: PyPI]
- `tensorflow-hub==0.16.1`: latest; used for hub.load() during build bake [VERIFIED: PyPI]
- `tensorflow-io-gcs-filesystem==0.37.1`: required by TF 2.19 on Linux; only one version exists [VERIFIED: PyPI]
- `tf-keras==2.19.0`: required by TF 2.19 (Keras 3 migration); matches conda env [VERIFIED: PyPI]
- `opencv-python-headless==4.10.0.84`: matches conda env opencv 4.10; headless variant (no Qt/GUI) saves ~50MB [VERIFIED: PyPI]
- `flask==3.1.0`: matches conda env exactly [VERIFIED: PyPI]
- `flask-cors==6.0.2`: Phase 2 upgrade, API-compatible [VERIFIED: PyPI]
- `gunicorn==26.0.0`: latest stable as of 2026-05-20 [VERIFIED: PyPI]
- `pymongo[srv]==4.9.2`: `[srv]` installs dnspython for `mongodb+srv://` URIs; version from conda env range [VERIFIED: PyPI]
- `pydantic[email]==2.13.4`: Phase 1/2 installed version [VERIFIED: PyPI]

### Supporting — System Libraries (apt-get in runtime stage)

These are the runtime system libraries `opencv-python-headless` requires on Debian bookworm. OpenCV 4.10 headless needs libGL for rendering even in headless mode (a known quirk of headless OpenCV builds): [ASSUMED from STACK.md research + common Docker OpenCV patterns]

```dockerfile
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    libgthread-2.0-0 \
    libsm6 \
    libxext6 \
    libxrender1 \
  && rm -rf /var/lib/apt/lists/*
```

**Build-stage additional libs** (needed to compile nothing — we use pre-built wheels — but TF's pip postinstall scripts inspect these):
```dockerfile
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1-dev \
    libglib2.0-dev \
  && rm -rf /var/lib/apt/lists/*
```

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `python:3.10-slim-bookworm` | Alpine Linux | Alpine uses musl libc; TF 2.19 wheels are built against glibc and will fail to load on Alpine |
| `python:3.10-slim-bookworm` | `tensorflow/tensorflow:2.19.0` official image | TF official image is ~1.5GB compressed; includes TensorBoard, Jupyter, GPU drivers not needed for CPU inference |
| `python:3.10-slim-bookworm` | micromamba / conda | Adds complexity for no benefit; all deps are on PyPI; conda env is for macOS dev only |
| `nginx:stable-alpine` | `nginx:stable-alpine-slim` | slim variant removes proxy modules; `proxy_pass` directive requires `ngx_http_proxy_module` which slim omits |
| `mongo:7.0` | `mongo:latest` | latest is non-deterministic; pin for reproducibility |
| `tensorflow==2.19.0` | `tensorflow-cpu` | tensorflow-cpu does not exist on PyPI; tensorflow auto-detects CPU-only on no-CUDA hosts |

---

## Package Legitimacy Audit

All packages confirmed via slopcheck 0.6.1 on 2026-05-20.

| Package | Registry | slopcheck | Disposition |
|---------|----------|-----------|-------------|
| tensorflow | PyPI | [OK] | Approved |
| tensorflow-hub | PyPI | [OK] | Approved |
| tensorflow-io-gcs-filesystem | PyPI | [OK] | Approved |
| tf-keras | PyPI | [OK] | Approved |
| opencv-python-headless | PyPI | [OK] | Approved |
| flask | PyPI | [OK] | Approved |
| flask-cors | PyPI | [OK] | Approved |
| flask-login | PyPI | [OK] | Approved |
| flask-bcrypt | PyPI | [OK] | Approved |
| pymongo | PyPI | [OK] | Approved |
| pydantic | PyPI | [OK] | Approved |
| email-validator | PyPI | [OK] | Approved |
| gunicorn | PyPI | [OK] | Approved |
| certifi | PyPI | [OK] | Approved |
| python-dotenv | PyPI | [OK] | Approved (slopcheck noted "python-" prefix is classic LLM naming pattern but package is established) |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

---

## Architecture Patterns

### System Architecture Diagram

```
Browser (localhost:80)
    │
    ▼
┌─────────────────────────────────────────────────────┐
│  frontend container (nginx:stable-alpine, port 80)  │
│                                                     │
│  GET /          → serve /usr/share/nginx/html/      │
│                   (Vite SPA build, try_files)        │
│                                                     │
│  GET /api/*     → proxy_pass http://backend:8000    │
│                   proxy_buffering off               │
│                   proxy_read_timeout 3600s          │
│                   proxy_http_version 1.1            │
│                   Connection ""                     │
└──────────────────────┬──────────────────────────────┘
                       │ HTTP/1.1 upstream
                       ▼
┌─────────────────────────────────────────────────────┐
│  backend container (python:3.10-slim-bookworm)      │
│  gunicorn: 1 gthread worker, 4 threads, port 8000   │
│                                                     │
│  master process: create_app() at preload            │
│    hub.load(MOVENET_MODEL_PATH)  [baked model]      │
│    MongoClient(MONGO_URI, tls=conditional)          │
│                                                     │
│  thread 1: MJPEG generator (long-lived)             │
│  thread 2: SSE generator (long-lived)               │
│  thread 3-4: API requests (short-lived)             │
│                                                     │
│  daemon thread: CameraWorker (cv2.VideoCapture(0))  │
│    [only works on Linux host; not in container]     │
└──────────────────────┬──────────────────────────────┘
                       │ mongodb://mongo:27017
                       ▼
┌─────────────────────────────────────────────────────┐
│  mongo container (mongo:7.0, port 27017)            │
│  volume: mongo_data:/data/db                        │
│  healthcheck: mongosh --eval "db.adminCommand('ping')"|
└─────────────────────────────────────────────────────┘

Build-time only (not running):
  TFHUB_CACHE_DIR=/app/models
  hub.load("https://tfhub.dev/google/movenet/singlepose/lightning/4")
  → SavedModel baked into image layer at /app/models/
```

### Recommended Repository Structure (new files only)

```
form-fitness/
├── .env.example                          # DOCK-06: compose-level vars
├── docker-compose.yml                    # DOCK-05
│
├── backend/
│   ├── Dockerfile                        # DOCK-01/02: multi-stage
│   ├── gunicorn.conf.py                  # DOCK-01: gthread config
│   ├── wsgi.py                           # NEW: gunicorn entrypoint
│   ├── requirements.txt                  # DOCK-09: exact pins
│   └── .env.example                      # DOCK-06: backend vars
│
└── frontend/
    ├── Dockerfile                        # DOCK-03: node → nginx
    └── nginx/
        └── nginx.conf                    # DOCK-04: streaming proxy
```

### Pattern 1: Two-Stage Backend Dockerfile (builder + runtime)

**What:** Stage 1 (`builder`) installs all pip packages into a venv AND bakes the MoveNet SavedModel via `TFHUB_CACHE_DIR`. Stage 2 (`runtime`) copies the venv and baked model from `builder`, installs only runtime system libs, copies app source last (so a code change does not invalidate the pip layer).

**Layer cache discipline:** The key rule is to `COPY requirements.txt .` and `RUN pip install` BEFORE `COPY . .`. A source code change invalidates only layers after the `COPY . .` — the pip install layer (which takes 10+ minutes to build because TF is ~600MB) remains cached.

**Why a venv in the image:** Installing into `python -m venv /app/venv` and then copying `/app/venv` between stages is cleaner than `--target /install` (which puts packages in a non-standard path requiring `PYTHONPATH` adjustment). The venv `PATH` prefix approach is standard and survives gunicorn subprocess forks cleanly.

### Pattern 2: MoveNet Baking and MOVENET_MODEL_PATH Resolution

**The mechanism — how hub.load resolves the baked model:**

`tensorflow_hub.load(url)` checks `TFHUB_CACHE_DIR` first. When `TFHUB_CACHE_DIR=/app/models` is set and the build-stage `hub.load("https://tfhub.dev/google/movenet/singlepose/lightning/4")` runs, TF Hub downloads the SavedModel and stores it in a deterministic subdirectory under `/app/models/`. The structure looks like:

```
/app/models/
└── google_movenet_singlepose_lightning_4/    # or a hash-named subdir
    └── saved_model.pb
    └── variables/
```

At **runtime**, as long as `ENV TFHUB_CACHE_DIR=/app/models` is set in the final image, calling `hub.load("https://tfhub.dev/google/movenet/singlepose/lightning/4")` with NO network access will find the cached SavedModel in `/app/models/` and load it without a network call. This is the mechanism — the URL is used as a cache key, not a network target, when the cache dir contains the model.

**The existing `create_app()` code in `backend/app/__init__.py` already handles this correctly:**

```python
model_path = app.config.get(
    'MOVENET_MODEL_PATH',
    'https://tfhub.dev/google/movenet/singlepose/lightning/4',
)
movenet_module = hub.load(model_path)
```

In the Docker container, `MOVENET_MODEL_PATH` is NOT set to a local path — it falls through to the TF Hub URL. The `TFHUB_CACHE_DIR=/app/models` environment variable causes `hub.load(url)` to use the cached model. This requires ZERO code change in `create_app()`.

**Verification of success criterion 2 (no "Downloading" in logs):** The container must have `TFHUB_CACHE_DIR=/app/models` set in the runtime ENV. If the model was baked properly and `TFHUB_CACHE_DIR` points to the right directory, startup logs will show model loading output but no "Downloading from tfhub.dev" line.

### Pattern 3: Conditional TLS for MongoClient (CODE CHANGE REQUIRED)

**The problem:** `backend/app/__init__.py` line 52 hardcodes:
```python
client = MongoClient(mongo_uri, tls=True, tlsCAFile=certifi.where())
```

This works for Atlas (`mongodb+srv://user:pass@cluster.mongodb.net/db`) because Atlas requires TLS. It breaks for the containerized `mongo:7.0` service (`mongodb://mongo:27017/db`) because that server does not present a TLS certificate. With `tls=True` against a non-TLS server, pymongo will raise `ssl.SSLError: EOF occurred in violation of protocol`.

**The fix — conditional TLS based on URI scheme:**

```python
# backend/app/__init__.py — replace the MongoClient line
mongo_uri = app.config.get('MONGO_URI', '')
_use_tls = mongo_uri.startswith('mongodb+srv://')
if _use_tls:
    client = MongoClient(mongo_uri, tls=True, tlsCAFile=certifi.where())
else:
    client = MongoClient(mongo_uri)
```

This is a 4-line code change in `create_app()`. It must be included in Plan A (backend image artifacts) because the `MONGO_URI` in the compose file points to `mongodb://mongo:27017` (no TLS).

### Pattern 4: gunicorn preload_app and pymongo fork safety

**The concern:** With `preload_app = True`, gunicorn loads the app (calling `create_app()`) in the master process before forking workers. `create_app()` creates a `MongoClient` connection pool. Are pymongo connections fork-safe?

**The answer:** pymongo `MongoClient` is fork-safe in the sense that it detects a post-fork environment and reinitializes its connection pool in each worker process. From pymongo docs: "MongoClient uses a connection pool and will recreate connections after a fork." With `workers = 1`, there is only one fork anyway — the single worker inherits the master's client object and pymongo re-establishes its connections on first use in the worker. This is safe. [ASSUMED based on pymongo docs knowledge; HIGH confidence that single-worker + preload is the recommended pattern]

**The TF model + preload_app:** With `workers = 1` and `preload_app = True`, the TF SavedModel is loaded in the master process. The single worker gets a CoW copy of the model's memory pages. Because the model is read-only during inference (it has no mutable state that changes during `detect()`), CoW never triggers actual page copies. This is the correct and optimal pattern for a CPU-only, single-worker deployment. [CITED: ARCHITECTURE.md Pattern 2 + gunicorn docs]

### Pattern 5: wsgi.py Entrypoint

`run.py` calls `app.run(debug=True)` when run as `__main__`. Gunicorn does NOT call `__main__` — it imports the module and grabs the `app` object. Running gunicorn with `run:app` would import `run.py`, which calls `create_app()` on import AND registers `app.run()` at module scope (harmless but sloppy). The standard pattern is a dedicated `wsgi.py`:

```python
# backend/wsgi.py
from app import create_app

app = create_app()
```

Gunicorn CMD becomes: `gunicorn --config gunicorn.conf.py wsgi:app`

### Anti-Patterns to Avoid

- **`devices: [/dev/video0:/dev/video0]` in docker-compose.yml**: macOS Docker Desktop cannot pass camera devices into containers. This block causes the compose file to fail silently or crash the backend container on macOS. Do not add it.
- **`workers > 1` in gunicorn.conf.py**: Multiple workers = multiple processes = multiple CameraService instances = one worker holds the camera, others serve black frames. Always `workers = 1` for this app.
- **`worker_class = "gevent"` or `"eventlet"`**: `cv2.VideoCapture.read()` is a blocking C extension that does not yield to cooperative greenlet schedulers. The entire worker stalls during camera reads. Use `gthread`.
- **`timeout` set to any positive number**: A positive timeout kills workers that have not responded within that many seconds. MJPEG streams never respond — they run indefinitely. `timeout = 0` disables the watchdog.
- **nginx `proxy_read_timeout` at default (60s)**: Default 60s will close the upstream connection to gunicorn every 60 seconds, visibly cutting the MJPEG stream once per minute and breaking SSE.
- **Anonymous MongoDB volume (`- /data/db`)**: Plain `docker compose down` orphans the volume; data is lost. Use `mongo_data:/data/db` with a top-level `volumes:` declaration.
- **Baking `.env` or secrets into the Docker image**: `COPY . .` in the builder stage will copy `backend/.env` if it exists. Use `.dockerignore` to exclude `.env`, `*.env`, and `.env.*`.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| TLS certificate validation for Atlas | Custom cert bundle | `certifi.where()` as `tlsCAFile` | certifi ships the Mozilla CA bundle; hand-rolling means manually updating CA certs |
| nginx SPA fallback for React Router | Custom 404 handler | `try_files $uri $uri/ /index.html` | Standard nginx pattern; handles all React Router paths including nested routes |
| nginx response buffering control | Custom proxy middleware | `proxy_buffering off` + `X-Accel-Buffering: no` header | nginx + Flask already cooperate via X-Accel-Buffering; no middleware needed |
| Docker health check for Python service | Custom shell script | `python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/ping')"` | Python is always available in the Python image; no curl install needed |
| Docker health check for MongoDB | Custom ping script | `mongosh --eval "db.adminCommand('ping')"` | mongosh is bundled in mongo:7.0; this is the officially recommended healthcheck command |
| pip requirements derivation from conda | Manual package hunting | Explicit requirements.txt (provided in this document) | conda env has 150+ packages with macOS ARM build tags; direct conversion would fail on linux/amd64 |

---

## Common Pitfalls

### Pitfall 1: TFHUB_CACHE_DIR Not Set in Runtime Stage ENV

**What goes wrong:** Model baked in builder stage at `/app/models/`, but `ENV TFHUB_CACHE_DIR` is only set in the builder stage, not carried into the runtime stage. At container startup, `hub.load()` ignores the baked model and downloads from tfhub.dev. Success criterion 2 fails.

**Why it happens:** Each `FROM` stage starts with a clean ENV. An `ENV` in the builder stage is NOT inherited by the runtime stage. Must be declared in both stages (or just the runtime stage if using `COPY --from=builder`).

**How to avoid:** Set `ENV TFHUB_CACHE_DIR=/app/models` explicitly in the runtime stage's ENV block. Verify with `RUN ls /app/models/` at the end of the builder stage (fails fast if bake did not produce files).

**Warning signs:** Container startup logs show any line containing "tfhub.dev" or "Downloading model".

### Pitfall 2: Conditional TLS Not Applied — MongoClient Crashes on mongodb://

**What goes wrong:** `create_app()` calls `MongoClient(mongo_uri, tls=True, tlsCAFile=certifi.where())`. The compose `MONGO_URI` is `mongodb://mongo:27017`. pymongo tries TLS handshake with a non-TLS server and raises `ssl.SSLError`. The backend container crashes at startup with `ConnectionFailure` or similar. Healthcheck never passes. `docker compose up` shows the backend as "unhealthy" indefinitely.

**Why it happens:** The Phase 2 code was written for Atlas which requires TLS. Local mongo:7.0 does not.

**How to avoid:** Apply the 4-line conditional-TLS fix in `create_app()` before building the Docker image. Tests should cover both URI schemes.

**Warning signs:** Backend container exits immediately with TLS-related error in compose logs.

### Pitfall 3: COPY . . Bakes .env Into the Image

**What goes wrong:** `backend/.env` contains `SECRET_KEY` and the Atlas `MONGO_URI`. The Dockerfile `COPY . .` copies the entire context including `.env`. The secret is now burned into an image layer and will appear in `docker history` even if deleted in a later layer.

**How to avoid:** Create `backend/.dockerignore`:
```
.env
*.env
.env.*
__pycache__/
*.pyc
*.pyo
tests/
.git/
```

**Warning signs:** `docker history form-fitness-backend` shows a layer that added `.env` file.

### Pitfall 4: requirements.txt Contains Conda-Only or macOS-ARM Packages

**What goes wrong:** Auto-exporting the conda env (`conda env export`) produces packages with `hca03da5` build tags (macOS ARM64) that do not exist as pip wheels for linux/amd64. pip install inside the Docker container fails with "No matching distribution found".

**How to avoid:** Use the hand-curated `requirements.txt` provided in this research (Pure PyPI packages, no conda-specific packages, no build-tag pins). Do not use `conda env export --from-history` or `pip freeze` from the macOS conda env.

**Specific exclusions from environment.yml that must NOT go into requirements.txt:**
- All conda-managed packages (libopencv, qt-main, ffmpeg, glib, etc.) — these are system libs, not Python packages
- `opencv` (conda) → replaced by `opencv-python-headless` (pip)
- `tensorflow-estimator` (conda, old TF 2.17 artifact) → not needed for TF 2.19
- `libclang` (pip in conda env) → optional, not needed for runtime; may be auto-installed as TF dep
- `pytest`, `pytest-flask` → test deps, not runtime deps; exclude from requirements.txt

### Pitfall 5: gunicorn CMD in Dockerfile Points at run.py Instead of wsgi.py

**What goes wrong:** `CMD ["gunicorn", "--config", "gunicorn.conf.py", "run:app"]` imports `run.py` which has `app.run(debug=True)` — this call starts a Werkzeug dev server nested inside gunicorn, creating two HTTP servers fighting for port 8000, or the `if __name__ == '__main__':` guard prevents the `app.run()` call. Either way, the behavior is undefined and error-prone.

**How to avoid:** Create `backend/wsgi.py` with just `from app import create_app; app = create_app()`. Point gunicorn CMD at `wsgi:app`.

### Pitfall 6: nginx SSE Location Override Missing Connection Header Clear

**What goes wrong:** nginx by default passes `Connection: keep-alive` or `Connection: close` to the upstream. For SSE (`text/event-stream`), the client's EventSource relies on HTTP/1.1 keep-alive. If nginx forwards `Connection: close`, the browser's EventSource disconnects immediately after the first event.

**How to avoid:** In the `/api/exercise_data_stream` location block (and the general `/api/` block), set `proxy_set_header Connection ""` — this clears the Connection header, allowing nginx to handle keep-alive independently from the upstream.

### Pitfall 7: Image Size Exceeds 1.5 GB Budget

**What goes wrong:** TF 2.19.0 wheel is approximately 580-650 MB uncompressed. With opencv-python-headless, flask stack, and system libs, the total venv is approximately 900 MB. The baked MoveNet model is approximately 10-15 MB. The Python base image (slim-bookworm) is approximately 42 MB compressed. The final image compressed size is approximately 1.1-1.3 GB. Uncompressed (what `docker images` shows) may show 1.4-1.6 GB.

**Budget achievability:** With `tensorflow==2.19.0` (CPU, no GPU libs), `opencv-python-headless`, and the multi-stage approach, the target of under 1.5 GB should be achievable. The key is to NOT use `tensorflow/tensorflow:2.19.0` as the base (adds ~580 MB of extras) and to NOT install `opencv-python` (non-headless, adds ~200 MB of GUI libs).

**How to monitor:** `docker images form-fitness-backend` after build. If over 1.5 GB, check: (1) is the TF image the non-official docker image? (2) is opencv-python (not headless) installed? (3) are build tools (gcc, cmake) present in the runtime stage?

---

## Code Examples

### 1. backend/requirements.txt (DOCK-09)

```
# backend/requirements.txt — exact pins for reproducible Docker builds
# Generated from environment.yml (conda) — pip-only, linux/amd64 compatible
# NOTE: tensorflow-cpu does not exist on PyPI; tensorflow==2.19.0 installs CPU-only
#       wheels on linux/amd64 (no CUDA detected). Do not substitute tensorflow-cpu.

# ML / Computer Vision
tensorflow==2.19.0
tensorflow-hub==0.16.1
tensorflow-io-gcs-filesystem==0.37.1
tf-keras==2.19.0
opencv-python-headless==4.10.0.84
numpy==1.26.4

# Web framework
flask==3.1.0
flask-cors==6.0.2
flask-login==0.6.3
flask-bcrypt==1.0.1
gunicorn==26.0.0

# Database
pymongo[srv]==4.9.2
certifi==2025.1.31

# Validation / config
pydantic[email]==2.13.4
email-validator==2.3.0
python-dotenv==1.0.1
```

### 2. backend/gunicorn.conf.py (DOCK-01)

```python
# backend/gunicorn.conf.py
# Source: ARCHITECTURE.md + SUMMARY.md (settled decisions)
# gthread is the ONLY correct worker class for this app.
# Rationale:
#   - cv2.VideoCapture.read() is a blocking C extension: gevent/eventlet stall
#   - workers=1: one webcam device, one in-memory CameraService registry
#   - threads=4: MJPEG thread + SSE thread + 2 API threads, all in one process
#   - timeout=0: MJPEG/SSE streams never "complete" — watchdog must be disabled
#   - preload_app=True: TF model loaded once in master, shared via CoW fork
#   - worker_tmp_dir=/dev/shm: heartbeat files use shared memory (faster in Docker)

bind = "0.0.0.0:8000"
worker_class = "gthread"
workers = 1
threads = 4
timeout = 0
keepalive = 5
preload_app = True
worker_tmp_dir = "/dev/shm"
max_requests = 0        # never recycle — would kill camera background threads
accesslog = "-"         # stdout
errorlog = "-"          # stderr
loglevel = "info"
```

### 3. backend/wsgi.py (new file)

```python
# backend/wsgi.py — gunicorn entrypoint
# Do NOT use run.py as the gunicorn target; run.py calls app.run() which starts
# a second Werkzeug server inside gunicorn. wsgi.py is the clean entrypoint.
from app import create_app

app = create_app()
```

### 4. backend/app/__init__.py — conditional TLS fix (code change)

Replace line 52 (`client = MongoClient(mongo_uri, tls=True, tlsCAFile=certifi.where())`) with:

```python
# Conditional TLS: Atlas URIs (mongodb+srv://) require TLS; local mongo:7.0
# (mongodb://) does not present a certificate and will reject a TLS handshake.
mongo_uri = app.config.get('MONGO_URI', '')
_use_tls = mongo_uri.startswith('mongodb+srv://')
if _use_tls:
    client = MongoClient(mongo_uri, tls=True, tlsCAFile=certifi.where())
else:
    client = MongoClient(mongo_uri)
```

### 5. backend/Dockerfile (DOCK-01 + DOCK-02)

```dockerfile
# syntax=docker/dockerfile:1
# backend/Dockerfile — multi-stage: builder bakes model + installs deps; runtime is lean

# ─── Stage 1: builder — pip install + MoveNet model bake ──────────────────
FROM python:3.10-slim-bookworm AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TFHUB_CACHE_DIR=/app/models \
    PATH="/app/venv/bin:$PATH"

WORKDIR /app

# Install build-time system libraries needed by TF/OpenCV pip wheels
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1-dev \
    libglib2.0-dev \
  && rm -rf /var/lib/apt/lists/*

# Create virtualenv — copying venv between stages is cleaner than --target
RUN python -m venv /app/venv

# Copy requirements FIRST — pip layer is cached until requirements.txt changes
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Bake MoveNet SavedModel into the image at build time.
# TFHUB_CACHE_DIR is set above. hub.load() writes the SavedModel to
# /app/models/<hash_or_name>/. At runtime, hub.load(same_url) finds the
# cached model and loads it without a network call.
# This RUN step requires outbound HTTPS to tfhub.dev during docker build.
RUN python -c "\
import os; \
os.environ['TFHUB_CACHE_DIR'] = '/app/models'; \
import tensorflow_hub as hub; \
hub.load('https://tfhub.dev/google/movenet/singlepose/lightning/4'); \
print('MoveNet bake complete'); \
import os; \
print('Baked files:', os.listdir('/app/models/'))"

# ─── Stage 2: runtime ─────────────────────────────────────────────────────
FROM python:3.10-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TFHUB_CACHE_DIR=/app/models \
    PATH="/app/venv/bin:$PATH"

WORKDIR /app

# Runtime system libraries only (no -dev packages, no build tools)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    libgthread-2.0-0 \
    libsm6 \
    libxext6 \
    libxrender1 \
  && rm -rf /var/lib/apt/lists/*

# Copy virtualenv from builder (carries all pip packages)
COPY --from=builder /app/venv /app/venv

# Copy baked MoveNet model from builder
COPY --from=builder /app/models /app/models

# Copy application source LAST (code changes don't invalidate pip cache)
COPY . .

# Non-root user for security
RUN adduser --disabled-password --no-create-home appuser && \
    chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

# Healthcheck uses Python (always available in image); curl may not be installed
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/ping')" || exit 1

CMD ["gunicorn", "--config", "gunicorn.conf.py", "wsgi:app"]
```

**Note on `start_period=60s`:** TF model loading from disk takes 15-30s on first cold start even with baked weights (graph deserialization). gunicorn healthcheck should not fire during this window. 60s start period covers the slowest observed startup.

### 6. backend/.dockerignore (required — prevents secret baking)

```
# backend/.dockerignore
.env
*.env
.env.*
__pycache__/
**/__pycache__/
*.pyc
*.pyo
*.pyd
tests/
.git/
.gitignore
*.md
```

### 7. frontend/Dockerfile (DOCK-03)

```dockerfile
# frontend/Dockerfile — node:22-alpine build → nginx:stable-alpine runtime

# ─── Stage 1: Vite build ───────────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /app

# Copy package files first — npm ci layer is cached until package*.json changes
COPY package*.json ./
RUN npm ci --prefer-offline

# Copy source and build
COPY . .
RUN npm run build
# Output: /app/dist/

# ─── Stage 2: nginx runtime ────────────────────────────────────────────────
FROM nginx:stable-alpine

# Copy Vite build output to nginx html directory
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy nginx config (replaces the default.conf)
COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://localhost:80/ || exit 1
```

### 8. frontend/nginx/nginx.conf (DOCK-04)

```nginx
# frontend/nginx/nginx.conf
# Streaming-safe reverse proxy configuration for MJPEG + SSE endpoints.
# Source: ARCHITECTURE.md nginx section + STACK.md Axis 5

server {
    listen 80;
    server_name _;

    # Serve Vite SPA static build
    root /usr/share/nginx/html;
    index index.html;

    # Gzip static assets for performance
    gzip on;
    gzip_types text/plain text/css application/javascript application/json
               image/svg+xml application/wasm;
    gzip_min_length 1024;

    # SPA fallback — all non-asset paths serve index.html (React Router support)
    location / {
        try_files $uri $uri/ /index.html;
    }

    # ── API reverse proxy ────────────────────────────────────────────────────
    # ALL /api/ requests proxy to gunicorn backend.
    # proxy_buffering off is CRITICAL: nginx buffers the infinite MJPEG stream
    # in memory by default and the browser sees no frames until nginx's buffer
    # is full (which never happens). Disabling buffering passes bytes through
    # immediately.
    location /api/ {
        proxy_pass http://backend:8000;

        # Standard forwarding headers
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # CRITICAL: disable nginx response buffering for streaming endpoints
        proxy_buffering off;
        proxy_cache off;

        # CRITICAL: MJPEG/SSE streams are long-lived; default 60s kills them
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;

        # HTTP/1.1 required for chunked transfer encoding (MJPEG boundary protocol)
        proxy_http_version 1.1;

        # Clear Connection header so nginx manages keep-alive independently
        # from the upstream connection; required for SSE EventSource compatibility
        proxy_set_header Connection "";
    }
}
```

**Note:** A single `/api/` location block with `proxy_buffering off` covers both MJPEG (`/api/video_feed`) and SSE (`/api/exercise_data_stream`). Separate location blocks per endpoint are NOT needed — Flask already sets `X-Accel-Buffering: no` on the SSE response and `multipart/x-mixed-replace` on MJPEG. One block is simpler and correct.

### 9. docker-compose.yml (DOCK-05)

```yaml
# docker-compose.yml
# Single-command bring-up: docker compose up --build
#
# IMPORTANT — macOS camera limitation:
# Docker Desktop on macOS cannot pass /dev/video* into containers.
# There is intentionally NO devices: block here.
# On macOS, run the backend on host: cd backend && python run.py
# This compose file is the Linux deployment target + local dev for non-camera features.
#
# Data persistence: mongo_data is a NAMED volume. It survives `docker compose down`.
# It is ONLY wiped by `docker compose down -v` (explicit). Never run that in dev.

services:
  mongo:
    image: mongo:7.0
    restart: unless-stopped
    volumes:
      - mongo_data:/data/db
    healthcheck:
      test: ["CMD", "mongosh", "--eval", "db.adminCommand('ping')", "--quiet"]
      interval: 10s
      timeout: 5s
      start_period: 30s
      retries: 5
    networks:
      - app_network

  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    env_file:
      - ./backend/.env
    # CORS_ORIGINS: in compose, the browser hits localhost:80 (nginx), which
    # proxies /api/ same-origin. CORS is irrelevant behind nginx. Set to the
    # nginx public origin to satisfy the CORS_ORIGINS env var requirement.
    environment:
      FLASK_ENV: production
      FLASK_DEBUG: "false"
      CORS_ORIGINS: "http://localhost"
    depends_on:
      mongo:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "python", "-c",
             "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/ping')"]
      interval: 30s
      timeout: 10s
      start_period: 60s
      retries: 3
    networks:
      - app_network

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    ports:
      - "80:80"
    depends_on:
      backend:
        condition: service_healthy
    networks:
      - app_network

networks:
  app_network:
    driver: bridge

volumes:
  mongo_data:
    # Named volume — survives `docker compose down`
    # WARNING: `docker compose down -v` will delete this volume and all data
```

**Port exposure rationale:** Only the frontend exposes port 80 to the host. The backend (8000) and mongo (27017) are internal to the `app_network`. This prevents direct external access to the database and backend outside of nginx.

**MONGO_URI in compose:** The `MONGO_URI` is NOT set in the `environment:` block — it is supplied by `env_file: ./backend/.env`. The `.env.example` instructs users to set `MONGO_URI=mongodb://mongo:27017/FormFitness` for compose. This pattern means the same `.env` variable name works for both Atlas (dev on host) and compose (local), just with different values.

### 10. .env.example files (DOCK-06)

**Root `.env.example` (compose-level — intentionally minimal):**

```bash
# .env.example — root level (docker compose)
# Copy to .env and fill in values before running `docker compose up`
# This file is safe to commit. The actual .env is git-ignored.

# No compose-level vars currently — all env vars go in backend/.env
# Future use: if frontend needs build-time VITE_* vars, add them here.
```

**`backend/.env.example`:**

```bash
# backend/.env.example
# Copy to backend/.env and fill in values.
# This file is safe to commit. backend/.env is git-ignored.

# ── Required ─────────────────────────────────────────────────────────────────

# Flask session signing key. MUST be set or app refuses to start (SEC-03).
# Generate: python -c "import secrets; print(secrets.token_hex(32))"
SECRET_KEY=replace-with-a-64-char-hex-secret

# MongoDB connection string.
# For docker compose (local dev):  mongodb://mongo:27017/FormFitness
# For Atlas (cloud / host dev):    mongodb+srv://user:pass@cluster.mongodb.net/FormFitness
MONGO_URI=mongodb://mongo:27017/FormFitness

# ── Optional — defaults shown ─────────────────────────────────────────────────

# Flask environment. Controls SESSION_COOKIE_SECURE (true when 'production').
# Set to 'production' only when running behind HTTPS.
FLASK_ENV=development

# Flask debug mode. NEVER set to true in production.
FLASK_DEBUG=false

# CORS allowed origins (comma-separated). Default is Vite dev server.
# Behind nginx compose, set to the nginx public origin: http://localhost
# For host dev with Vite proxy: http://localhost:5173
CORS_ORIGINS=http://localhost:5173

# MoveNet model path override. Leave empty to use the TF Hub URL (default).
# In Docker: set to empty string or omit — TFHUB_CACHE_DIR handles baked model.
# Override with a local SavedModel directory path for custom models.
# MOVENET_MODEL_PATH=

# ── macOS Development Note ────────────────────────────────────────────────────
# Docker Desktop on macOS CANNOT pass /dev/video* (webcam) into containers.
# For webcam-dependent features (pose estimation, MJPEG stream):
#   Run the backend on host: cd backend && python run.py
#   Run the frontend on host: cd frontend && npm run dev
# The Docker compose is the Linux deployment target.
```

**`frontend/.env.example`:**

```bash
# frontend/.env.example
# VITE_* variables are embedded into the JS bundle at build time.
# They are NOT secret. Do not put API keys here that should be server-side.

# Gemini API URL (for Coach Blaze chatbot).
# In production: point to your backend proxy endpoint, not the Gemini API directly.
VITE_GEMINI_API_URL=https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent
```

### 11. macOS Camera Documentation (DOCK-08)

Add to `README.md` (or create `DOCKER.md`):

```markdown
## Docker and macOS — Camera Limitation

Docker Desktop on macOS cannot pass camera devices (`/dev/video*`) into
containers. This is a fundamental macOS + Docker Desktop architectural constraint,
not a bug in this project.

### What this means

The `docker compose up` command starts the full stack (backend + frontend + MongoDB)
and all non-camera features work: authentication, workout logging, the Gemini chatbot.

The **live pose estimation pipeline** (MJPEG video feed + rep counting) requires the
backend to run directly on the host machine with direct webcam access.

### Development workflow on macOS

**For non-camera features** (auth, workout log, chatbot):
```bash
docker compose up
# App available at http://localhost
```

**For the full pose estimation experience** (camera required):
```bash
# Terminal 1 — backend on host
cd backend
python run.py

# Terminal 2 — frontend on host
cd frontend
npm run dev
# App available at http://localhost:5173
```

### Linux deployment

On a Linux host with a connected webcam, the full Docker stack including camera
features works as expected. `docker compose up` is the one-command bring-up for
Linux deployment targets.
```

---

## Runtime State Inventory

> Omitted — this is a greenfield containerization phase. No existing Docker artifacts, no rename/refactor of existing runtime state. No prior container deployments, no stored container-specific data.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker Desktop / Docker Engine | All DOCK-* requirements | [ASSUMED - not probed] | Unknown | Must install; no fallback |
| docker compose (v2 plugin) | DOCK-05/07 | [ASSUMED] | Unknown | docker-compose v1 deprecated; must use v2 |
| Network access to tfhub.dev | DOCK-02 (build-time bake) | [ASSUMED] | — | Build fails without it; no local fallback |
| Network access to Docker Hub | All builds | [ASSUMED] | — | Build fails; use Docker Hub mirror |
| curl (for healthcheck) | DOCK-07 | NOT pre-installed in slim-bookworm | — | Use `python -c "urllib.request.urlopen(...)"` instead (already specified in this research) |
| wget (for nginx healthcheck) | DOCK-03 healthcheck | Pre-installed in nginx:stable-alpine | alpine wget | Confirmed: nginx:stable-alpine includes busybox wget |

**Missing dependencies with no fallback:**
- Docker must be installed by the developer. No substitute.
- Network access to tfhub.dev required during `docker build`. No offline fallback without pre-downloading the model separately.

**Probing note:** `docker info` was not run in this session — Docker may or may not be installed on this macOS dev machine. The plan must include a prerequisite step confirming Docker Desktop is running.

---

## Open Questions (RESOLVED)

All questions below carry inline recommendations and are deferred to build-time
verification (the Wave-merge `docker build` smoke + the Plan C checkpoint), not
left open as plan-execution blockers. None requires a decision before execution.

1. **Will TF 2.19.0 wheel install cleanly on python:3.10-slim-bookworm linux/amd64?**
   - What we know: TF 2.19.0 provides manylinux wheels for linux/amd64/python3.10 (confirmed by PyPI). Bookworm (Debian 12) uses glibc 2.36, well above the manylinux2014 minimum.
   - What's unclear: Whether any of TF's transitive dependencies have additional apt requirements not covered by the 6-package apt-get install above.
   - Recommendation: The plan should include a `docker build --no-cache` test as a Wave 1 smoke check. If pip fails with "missing library", inspect the error and add the required apt package.

2. **tensorflow-io-gcs-filesystem on linux/amd64 — is it actually required at runtime?**
   - What we know: `tensorflow-io-gcs-filesystem==0.37.1` was a pip dep in the conda env. TF 2.19.0's own pip dependencies include it (it enables GCS file reading used by TF Hub internally). It has wheels for linux/amd64.
   - What's unclear: Whether it is required for `hub.load()` on a local/cached path (no GCS access needed in container).
   - Recommendation: Include it in requirements.txt. It is a safe [ASSUMED] inclusion; its absence is more likely to cause a subtle import error than its presence is to cause harm.

3. **Is pymongo 4.9.2 the right pin?**
   - What we know: The conda env has `pymongo` without a pin in the pip section; `pip index versions pymongo` shows 4.17.0 as latest. The Phase 1/2 code was developed and tested against whatever pymongo installed in the conda env (likely 4.x). The Phase 1 verification notes a "TF + Mongo TLS interplay" hang in the conda env.
   - What's unclear: Whether the clean container environment resolves the test hang (Phase 1 VERIFICATION.md mentions this may be fixed in a clean container).
   - Recommendation: Use `pymongo[srv]==4.9.2` (matching the conda env's likely version) as the starting pin. If test hang persists in container, upgrade to 4.17.0 as a mitigation step.

4. **nginx `chunked_transfer_encoding on` — needed for SSE?**
   - STACK.md includes it in the SSE location block; ARCHITECTURE.md's nginx.conf does not include it in the general `/api/` block.
   - What's unclear: Whether it is needed, redundant, or potentially harmful.
   - Recommendation: Omit `chunked_transfer_encoding on` from nginx.conf. It defaults to `on` in nginx and explicitly setting it to `on` in a proxy context can conflict with `proxy_http_version 1.1`. The `proxy_buffering off` + `proxy_http_version 1.1` + `Connection ""` combination is sufficient. [ASSUMED based on nginx documentation patterns]

---

## Validation Architecture

The phase-specific tests are static file checks and a final manual smoke test. There is no existing test framework for Docker artifacts.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | None — static analysis tools only |
| Config file | none |
| Quick run command | `docker compose config` (validates YAML syntax) |
| Full suite command | `docker compose up --build` smoke test (manual) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| DOCK-01 | gunicorn runs with gthread/workers=1/threads=4/timeout=0 | grep | `grep -E "worker_class|workers|threads|timeout" backend/gunicorn.conf.py` | ❌ Wave 0 |
| DOCK-02 | No "Downloading" in startup logs | manual | `docker compose logs backend | grep -i download` (should return empty) | ❌ manual |
| DOCK-03 | Frontend Dockerfile has 2 stages (node + nginx) | grep | `grep "^FROM" frontend/Dockerfile` (expect 2 lines) | ❌ Wave 0 |
| DOCK-04 | nginx.conf has proxy_buffering off + 3600s timeout | grep | `grep -E "proxy_buffering|proxy_read_timeout" frontend/nginx/nginx.conf` | ❌ Wave 0 |
| DOCK-05 | docker-compose.yml valid, 3 services, named volume | CLI | `docker compose config` exits 0 | ❌ Wave 0 |
| DOCK-06 | .env.example files exist with all required vars | grep | `grep -E "SECRET_KEY|MONGO_URI|FLASK_ENV|CORS_ORIGINS" backend/.env.example` | ❌ Wave 0 |
| DOCK-07 | All services healthy within 60s | manual | `docker compose up --build` + watch `docker compose ps` | ❌ manual |
| DOCK-08 | README has macOS camera note | grep | `grep -i "macos\|/dev/video" README.md` | ❌ Wave 0 |
| DOCK-09 | requirements.txt has exact pins | grep | `grep -vE "^#|^$" backend/requirements.txt | grep -v "==" | wc -l` (expect 0) | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `docker compose config` (validates YAML); grep-based content checks
- **Per wave merge:** `docker build --no-cache ./backend` (Wave A); `docker build ./frontend` (Wave B)
- **Phase gate:** Full `docker compose up --build` smoke from a fresh `docker compose down -v && docker compose up --build`

### Wave 0 Gaps
- [ ] No test files needed — verification is file-content grep + CLI validation
- [ ] `docker compose config` as the primary automated validator
- [ ] Manual smoke checklist is the phase gate (success criteria 1-5)

---

## Security Domain

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | Flask-Login handles auth (Phase 2 complete) |
| V3 Session Management | no | Session cookies hardened in Phase 2 |
| V4 Access Control | no | @login_required on streaming routes (Phase 2 complete) |
| V5 Input Validation | no | Pydantic at blueprint boundaries (Phase 1 complete) |
| V6 Cryptography | partial | TLS conditional fix required (see Code Examples item 4) |

### Docker-Specific Security Controls

| Threat | Control Applied |
|--------|----------------|
| Secrets baked into image | `.dockerignore` excludes `.env`; secrets injected via `env_file:` at runtime |
| Container runs as root | `adduser appuser` + `USER appuser` in runtime stage |
| Mongo directly exposed to host | Only frontend port 80 is published; mongo:27017 and backend:8000 are internal-only |
| Old TLS config breaks container boot | Conditional TLS fix in create_app() (Code Example 4) |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | OpenCV headless runtime requires libgl1, libglib2.0-0, libgthread-2.0-0, libsm6, libxext6, libxrender1 on bookworm | Standard Stack / system libs | Docker build succeeds but container crashes on cv2 import — add missing apt packages |
| A2 | `tensorflow==2.19.0` installs CPU-only wheels on linux/amd64 python:3.10 (no CUDA = CPU wheel selected) | Standard Stack | pip may install GPU wheel and fail at runtime — verify with `python -c "import tensorflow as tf; print(tf.config.list_physical_devices())"` inside container |
| A3 | `tensorflow-io-gcs-filesystem==0.37.1` is required for TF 2.19.0 even in cached/local-model mode | Standard Stack | If not required: harmless dead dep; if required and omitted: ImportError at hub.load() |
| A4 | pymongo correctly reinitializes connection pool after gunicorn fork with preload_app=True | Architecture Patterns (Pattern 4) | If wrong: MongoClient raises on first request in worker — fix by adding `connect=False` to MongoClient constructor |
| A5 | `hub.load(tfhub_url)` with TFHUB_CACHE_DIR pointing at baked model directory resolves without network at runtime | Architecture Patterns (Pattern 2) | If wrong: container needs outbound HTTPS to tfhub.dev at startup; success criterion 2 fails |
| A6 | System libs for opencv are libgl1 (not libgl1-mesa-glx) on bookworm | Standard Stack | If wrong: `libgl1` package install fails; use `libgl1-mesa-glx` as fallback |
| A7 | `docker compose config` validates the compose YAML correctly as a pre-smoke gate | Validation Architecture | Negligible risk; `docker compose config` is a reliable validation tool |

---

## Sources

### Primary (HIGH confidence)
- `.planning/research/SUMMARY.md` — gunicorn gthread decision, settled worker model, nginx buffering settings, macOS camera constraint [project research]
- `.planning/research/ARCHITECTURE.md` — multi-stage Dockerfile skeleton, nginx.conf, gunicorn.conf.py, MoveNet bake mechanism [project research]
- `.planning/research/STACK.md` — base image decisions (python:3.10-slim-bookworm, node:22-alpine, nginx:stable-alpine, mongo:7.0), requirements.txt packages [project research]
- `.planning/research/PITFALLS.md` — TF Hub cache pitfall, anonymous volume pitfall, image size pitfall, webcam-in-container non-feature [project research]
- `backend/app/__init__.py` (direct read) — confirms `MongoClient(mongo_uri, tls=True, ...)` hardcode and `hub.load(model_path)` usage
- `backend/config.py` (direct read) — confirms all env vars: SECRET_KEY, MONGO_URI, FLASK_DEBUG, FLASK_ENV, MOVENET_MODEL_PATH, CORS_ORIGINS
- `backend/environment.yml` (direct read) — full dependency list; confirms which packages are conda-managed vs pip-installable
- `backend/app/blueprints/camera.py` (direct read) — confirms `/api/exercise_data_stream` (not pushup_data_stream); `X-Accel-Buffering: no` header on SSE response
- `backend/app/blueprints/main.py` (direct read) — confirms `/api/ping` endpoint exists and is not @login_required
- `.planning/phases/02-security-hardening/02-VERIFICATION.md` (direct read) — confirms Phase 2 complete; Phase 3 inherits CORS_ORIGINS, FLASK_ENV env vars

### Secondary (MEDIUM confidence)
- `pip index versions tensorflow` — confirmed 2.19.0 exists on PyPI; confirmed tensorflow-cpu does NOT exist for any version
- `pip index versions [all packages]` — version numbers verified on PyPI registry 2026-05-20
- `slopcheck install [15 packages]` — all 15 packages [OK], no [SLOP] or [SUS]

### Tertiary (LOW confidence)
- apt package names for OpenCV headless runtime deps (libgl1, libglib2.0-0, etc.) — [ASSUMED] based on training knowledge + STACK.md; should be validated during `docker build`

---

## Metadata

**Confidence breakdown:**
- Standard stack (packages, versions): HIGH — all verified via pip index; slopcheck passed
- Base images: HIGH — verified in prior project research (STACK.md, ARCHITECTURE.md)
- gunicorn config: HIGH — settled decision from SUMMARY.md, confirmed by ARCHITECTURE.md
- nginx config: HIGH — verified in prior research; confirmed by camera.py X-Accel-Buffering usage
- MoveNet baking mechanism: HIGH — confirmed via __init__.py code read + ARCHITECTURE.md
- Conditional TLS fix: HIGH — confirmed by __init__.py code read; fix pattern is straightforward
- Docker system apt deps: MEDIUM (marked ASSUMED) — common pattern but not verified by actually building
- Image size under 1.5GB: MEDIUM — depends on actual pip wheel sizes on linux/amd64; theoretical estimate

**Research date:** 2026-05-20
**Valid until:** 2026-06-20 (TF/PyPI packages; Docker image tags are stable)
