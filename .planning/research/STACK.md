# Technology Stack

**Project:** Form Fitness — Brownfield Modernization
**Researched:** 2026-05-19
**Overall Confidence:** HIGH (all versions verified against npm registry, pip index, and Context7 official docs)

---

## Axis 1: Tailwind CSS + shadcn/ui Migration (Vite + React 19)

### Decision: Tailwind CSS v4 + shadcn/ui (Tailwind v4 mode)

shadcn/ui officially supports Tailwind v4 as of its v4 release track. New Vite projects initialized with `npx shadcn@latest init -t vite` get Tailwind v4 by default. React 19 compatibility is fully supported. This is the right choice for a greenfield migration of the styling layer.

**Why Tailwind v4, not v3:**
- shadcn/ui's own docs explicitly state "Tailwind v4 and React 19 are now available for shadcn/ui" and that new projects default to v4.
- v4 eliminates `tailwind.config.js` in favor of CSS-first `@theme inline` blocks, which is simpler for dark-mode theming with CSS variables.
- The existing project has zero Tailwind today, so no migration penalty from v3.
- v3 continues to work for existing projects (non-breaking), but starting fresh in v3 would be a step backwards.

**Core Frontend Packages**

| Package | Version | Purpose | Confidence |
|---------|---------|---------|------------|
| `tailwindcss` | `^4.3.0` | Utility CSS engine | HIGH — verified npm registry |
| `@tailwindcss/vite` | `^4.3.0` | Vite plugin (replaces postcss config) | HIGH — confirmed in shadcn Vite docs |
| `shadcn` (CLI) | `^4.7.0` | Component scaffolding CLI | HIGH — verified npm registry |
| `lucide-react` | `^1.16.0` | Icon set used by shadcn components | HIGH — verified npm registry |
| `class-variance-authority` | `^0.7.1` | Variant styling utility | HIGH — verified npm registry |
| `clsx` | `^2.1.1` | Conditional class merging | HIGH — verified npm registry |
| `tailwind-merge` | `^3.6.0` | Prevents Tailwind class conflicts | HIGH — verified npm registry |
| `tw-animate-css` | `^1.4.0` | Animation utilities for shadcn | HIGH — verified npm registry |
| `@types/node` | `^25.9.1` | Required for path alias in vite.config.ts | HIGH — verified npm registry |

**shadcn component additions (install on demand via CLI):**
- `npx shadcn@latest add button card dialog badge progress` — start here; add more per page during UI work.

**What to avoid:**
- Do NOT install `tailwindcss@3` alongside `@tailwindcss/vite` — they are incompatible. The v4 plugin is its own package.
- Do NOT use `styled-components` or `@emotion/react` alongside Tailwind. The project currently has none; keep it that way.
- Do NOT configure `postcss.config.js` for Tailwind v4 in Vite — the `@tailwindcss/vite` plugin handles the PostCSS pipeline automatically. A manual `postcss.config.js` will conflict.
- Do NOT use `@tailwindcss/postcss` (the Next.js/non-Vite PostCSS adapter) — that is for Next.js; Vite uses `@tailwindcss/vite`.

**vite.config.ts changes required:**
```typescript
import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
})
```

**Dark mode setup for CSS `globals.css`:**
```css
@import "tailwindcss";

:root {
  --background: oklch(0.08 0 0);       /* near-black for dark-first */
  --foreground: oklch(0.95 0 0);
  --accent-violet: #6c3bee;
  --accent-teal: #2d4849;
  --accent-red: #7D3C3C;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-accent-violet: var(--accent-violet);
  --color-accent-teal: var(--accent-teal);
  --color-accent-red: var(--accent-red);
}
```

**ThemeProvider:** shadcn ships a `ThemeProvider` pattern for Vite (localStorage-backed, `document.documentElement.classList` toggling). Wrap `main.tsx` with it, defaulting to `"dark"` since the design is dark-first. Source confirmed at `https://github.com/shadcn-ui/ui/blob/main/apps/v4/content/docs/dark-mode/vite.mdx`.

**Confidence:** HIGH — all packages verified on npm registry; installation pattern confirmed from shadcn official Vite docs via Context7.

---

## Axis 2: Multi-Stage Docker for Flask + TensorFlow 2.19 + OpenCV + TF Hub Model

### Decision: `tensorflow/tensorflow:2.19.0` as builder base, copy venv to `python:3.10-slim-bookworm` runtime

TensorFlow 2.19.0 has an official Docker image on Docker Hub (`tensorflow/tensorflow:2.19.0`, ~580 MB, amd64 only, Ubuntu-based, Python 3.x). However, for this project the recommended pattern is:

**Stage 1 (builder): `python:3.10-slim-bookworm`**
- Install build deps (libgl1, libglib2.0, cmake, etc. needed by OpenCV)
- Create a virtualenv
- pip install all Python deps into the venv
- This avoids inheriting the full TF Docker image (which includes TensorBoard, Jupyter, and ~500 MB of extras we do not need)

**Stage 2 (runtime): `python:3.10-slim-bookworm`**
- Same base as builder for ABI compatibility
- Copy only the virtualenv from stage 1
- Install only runtime system libs (no build tools)
- Copy application code
- Download MoveNet weights during build (bake in, do not fetch at runtime)

**Why `python:3.10-slim-bookworm`, not Alpine:**
- TensorFlow 2.19.0 requires `glibc` (musl in Alpine is incompatible — TF wheels are compiled against glibc). Alpine will fail with binary incompatibility errors on TF pip wheels.
- OpenCV with VideoCapture also requires glibc and several shared libs (`libGL.so.1`, `libgthread-2.0.so.0`, etc.) that are available in Debian-based images but absent in Alpine.
- `python:3.10-slim-bookworm` is 42 MB, adds the required Debian libs, and matches the project's Python 3.10 requirement exactly.
- `python:3.10-slim-trixie` (42 MB) is also acceptable as it is the Debian 13 variant.

**Why NOT `micromamba`:**
- micromamba images replicate the conda environment but add complexity. For a Docker image, pip into a virtualenv is simpler, more reproducible, and produces a smaller image than a full conda env.
- The conda environment (`backend/environment.yml`) exists for local Mac development. Docker uses pip exclusively — convert the pip section to a `requirements.txt` for Docker.

**Why NOT `tensorflow/tensorflow:2.19.0` as the final stage:**
- The official TF image is ~580 MB compressed and includes GPU libraries, Jupyter, TensorBoard. This project runs CPU-only inference. `python:3.10-slim` + pip TF wheels produces a lean image.

**Backend `requirements.txt` (for Docker, extracted from environment.yml pip block + conda equivalents):**
```
tensorflow==2.19.0
tensorflow-hub==0.16.1
tensorflow-io-gcs-filesystem==0.37.1
tf-keras==2.19.0
opencv-python-headless==4.10.0.84
numpy==1.26.4
flask==3.1.0
flask-cors==6.0.2
flask-login==0.6.3
flask-bcrypt==1.0.1
pymongo==4.x
python-dotenv==1.0.1
pydantic==2.13.4
email-validator==2.3.0
gunicorn==26.0.0
certifi
```

**Important:** Use `opencv-python-headless` (not `opencv-python`) in Docker. The headless variant excludes the GUI display libraries (`libgtk`, etc.) which OpenCV's `VideoCapture` does not need when running in a server container. This saves ~50 MB and avoids install failures.

**System packages needed in runtime stage (apt):**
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

**Baking MoveNet weights:**
```dockerfile
# In builder stage, after installing tensorflow-hub:
RUN python -c "import tensorflow_hub as hub; hub.load('https://tfhub.dev/google/movenet/singlepose/lightning/4')"
ENV TFHUB_CACHE_DIR=/app/tfhub_cache
```
Copy the populated `$TFHUB_CACHE_DIR` to runtime stage. Update `Perceiver.py` to use the local path via env var. This eliminates the 10–30 second cold-start penalty on every container restart.

**Multi-stage Dockerfile skeleton (backend):**
```dockerfile
# syntax=docker/dockerfile:1
FROM python:3.10-slim-bookworm AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TFHUB_CACHE_DIR=/app/tfhub_cache \
    PATH="/app/venv/bin:$PATH"

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libgl1-dev \
    libglib2.0-dev \
  && rm -rf /var/lib/apt/lists/*

RUN python -m venv /app/venv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Bake MoveNet weights
RUN python -c "import tensorflow_hub as hub; hub.load('https://tfhub.dev/google/movenet/singlepose/lightning/4')"

# ----- Runtime stage -----
FROM python:3.10-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TFHUB_CACHE_DIR=/app/tfhub_cache \
    PATH="/app/venv/bin:$PATH"

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    libgthread-2.0-0 \
    libsm6 \
    libxext6 \
    libxrender1 \
  && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/venv /app/venv
COPY --from=builder /app/tfhub_cache /app/tfhub_cache
COPY . .

RUN adduser --disabled-password --no-create-home appuser && chown -R appuser /app
USER appuser

EXPOSE 8000
CMD ["gunicorn", "run:app", "--bind", "0.0.0.0:8000", "--workers", "1", \
     "--timeout", "120", "--graceful-timeout", "30"]
```

**Why `--workers 1` for gunicorn:**
The global `cam` and `exercise` state in `routes.py` is process-level mutable state. Until the camera registry refactor is complete, multiple workers would each have their own camera state, causing split-brain behavior. Use 1 worker now; bump to 2+ after the camera service refactor. Set `--timeout 120` because MJPEG frame generation and MoveNet inference can take longer than the default 30-second gunicorn timeout.

**Confidence:** HIGH for package versions (verified via pip index, Docker Hub API). MEDIUM for Dockerfile structure (derived from Docker official Python pattern + gunicorn docs + TF Hub env var knowledge from training — recommend testing the build before committing).

---

## Axis 3: Flask Security Hardening Libraries

### Decision matrix

| Concern | Library / Config | Version | Approach | Confidence |
|---------|-----------------|---------|---------|------------|
| CORS wildcard | `flask-cors` | `6.0.2` | `CORS(app, origins=["http://localhost:5173"], supports_credentials=True)` | HIGH |
| Input validation | `pydantic` | `2.13.4` | `BaseModel` subclasses, call `Model.model_validate(request.get_json())` in routes | HIGH |
| Email format validation | `email-validator` | `2.3.0` | Required by pydantic `EmailStr` — install alongside pydantic | HIGH |
| Session cookie flags | Flask built-in config | — | `SESSION_COOKIE_HTTPONLY=True`, `SESSION_COOKIE_SAMESITE='Lax'`, `SESSION_COOKIE_SECURE=True` (prod) | HIGH |
| Missing SECRET_KEY | Python assertion | — | `assert os.getenv('SECRET_KEY'), "SECRET_KEY not set"` in `config.py` before app starts | HIGH |
| DEBUG leak | Flask env var | — | `DEBUG = os.getenv('FLASK_DEBUG', 'false').lower() == 'true'` | HIGH |
| Session hardening | Flask-Login | existing | `login_manager.session_protection = "strong"` | HIGH |

**pydantic usage pattern for Flask routes:**
```python
from pydantic import BaseModel, EmailStr, field_validator
from pydantic import ValidationError

class RegisterSchema(BaseModel):
    email: EmailStr
    password: str

    @field_validator("password")
    @classmethod
    def password_min_length(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("password must be at least 8 characters")
        return v

@auth_bp.route("/register", methods=["POST"])
def register():
    try:
        body = RegisterSchema.model_validate(request.get_json() or {})
    except ValidationError as exc:
        return jsonify({"errors": exc.errors()}), 422
    # proceed with body.email, body.password
```

**Why pydantic v2, not marshmallow or cerberus:**
- pydantic v2 is the standard Python validation library in 2026, with Rust-backed core (`pydantic-core`) for speed and first-class IDE type inference.
- `ValidationError.errors()` returns structured JSON-ready error output.
- Already widely used in FastAPI projects — the pattern is portable if Flask is ever replaced.
- marshmallow is viable but requires more boilerplate and has no type inference benefit.
- cerberus is not in active development relative to pydantic.

**flask-cors 6.x upgrade note:**
The project currently uses flask-cors `3.0.10`. flask-cors `6.0.2` is the current release. The API (`CORS(app, origins=[...])`) is compatible — the upgrade is safe. Pin to `6.0.2` in requirements.

**What to avoid:**
- Do NOT use `CORS(app, resources={r"/api/*": {"origins": "*"}})` — this reproduces the existing wildcard bug.
- Do NOT set `SESSION_COOKIE_SECURE=True` in the Docker compose dev environment (HTTP). Gate it on an env var: `SESSION_COOKIE_SECURE = os.getenv('HTTPS_ONLY', 'false').lower() == 'true'`.
- Do NOT use Flask-Talisman for this project at this stage — it adds HTTP security headers (CSP, HSTS) but will break the MJPEG stream and SSE endpoints without careful per-endpoint exemption configuration. Add it in a later security hardening phase, not during this modernization milestone.

**Confidence:** HIGH — versions verified, pydantic pattern confirmed via Context7, Flask cookie config confirmed from CONCERNS.md cross-referenced with Flask docs.

---

## Axis 4: MongoDB in docker-compose for Dev Parity

### Decision: `mongo:7.0` with healthcheck via `mongosh --eval "db.adminCommand('ping')"`

**docker-compose service:**
```yaml
services:
  mongo:
    image: mongo:7.0
    restart: unless-stopped
    ports:
      - "27017:27017"
    environment:
      MONGO_INITDB_ROOT_USERNAME: ${MONGO_ROOT_USER:-admin}
      MONGO_INITDB_ROOT_PASSWORD: ${MONGO_ROOT_PASSWORD:-changeme}
      MONGO_INITDB_DATABASE: formfitness
    volumes:
      - mongo_data:/data/db
    healthcheck:
      test: ["CMD-SHELL", "mongosh --eval \"db.adminCommand('ping')\" --quiet"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 30s

  backend:
    build: ./backend
    depends_on:
      mongo:
        condition: service_healthy
    environment:
      MONGO_URI: mongodb://admin:changeme@mongo:27017/formfitness?authSource=admin
      SECRET_KEY: ${SECRET_KEY}
      FLASK_DEBUG: "false"

volumes:
  mongo_data:
```

**Why `mongo:7.0`, not `mongo:latest`:**
- `mongo:latest` is currently 7.x but pinning to `mongo:7.0` makes the compose file deterministic.
- MongoDB 7.0 is the current LTS release (long-term support through mid-2026+). Atlas free tier runs MongoDB 7.x — using 7.0 locally gives the closest dev parity to Atlas.

**`directConnection` note for single-node dev:**
When connecting pymongo to a single Docker node (not a replica set), the Atlas-style connection string works as-is. No `directConnection=true` is needed for a standalone `mongod`. Only add it if you later add a replica set init for session-level write concerns (out of scope for this milestone).

**Atlas vs local mongo:**
The `MONGO_URI` env var should point to `mongodb://...@mongo:27017/...` inside Docker compose, and to the Atlas URI outside it. Using `.env` with different values per environment handles this cleanly. Do NOT bake the Atlas URI into the Dockerfile or compose file.

**Why NOT mongo:8.0:**
MongoDB 8.0 was released but is not yet validated against the Atlas free tier version. Stick to 7.0 for dev parity with Atlas.

**Confidence:** HIGH — Docker Hub tags verified; mongosh ping healthcheck is the officially recommended pattern.

---

## Axis 5: gunicorn + nginx Serving a Vite-Built SPA

### Decision: gunicorn (Flask backend, port 8000) + nginx (SPA + reverse proxy, port 80)

**Architecture:**
```
Browser → nginx:80
  /           → serve dist/ (Vite build output), try_files → index.html
  /api/       → proxy_pass http://backend:8000
  /api/video_feed → proxy_pass with special streaming settings
```

**nginx Dockerfile (frontend):**
```dockerfile
# Stage 1: Build
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build          # outputs to /app/dist

# Stage 2: Serve
FROM nginx:stable-alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
```

**nginx.conf for SPA + API proxy:**
```nginx
server {
    listen 80;
    server_name _;

    root /usr/share/nginx/html;
    index index.html;

    # Gzip for static assets
    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;

    # SPA fallback — all non-asset paths serve index.html
    location / {
        try_files $uri $uri/ /index.html;
    }

    # API proxy to gunicorn
    location /api/ {
        proxy_pass http://backend:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 10s;
        proxy_read_timeout 120s;
    }

    # MJPEG stream — disable buffering
    location /api/video_feed {
        proxy_pass http://backend:8000;
        proxy_buffering off;
        proxy_cache off;
        proxy_set_header Host $host;
        proxy_read_timeout 300s;
    }

    # SSE stream — disable buffering
    location /api/pushup_data_stream {
        proxy_pass http://backend:8000;
        proxy_buffering off;
        proxy_cache off;
        proxy_set_header Connection '';
        proxy_http_version 1.1;
        chunked_transfer_encoding on;
        proxy_read_timeout 300s;
    }
}
```

**Critical nginx settings for streaming:**
- `proxy_buffering off` is required for both MJPEG (`/api/video_feed`) and SSE (`/api/pushup_data_stream`). Without it, nginx buffers the response and the browser sees no frames until the buffer is full or the connection closes.
- SSE additionally needs `proxy_http_version 1.1` and clearing `Connection` header to prevent nginx from closing keep-alive connections.
- The default `proxy_read_timeout` is 60s — MJPEG and SSE streams are long-lived, so set it to 300s or more.

**gunicorn version and config:**
- `gunicorn==26.0.0` — current stable as of 2026-05-19 (verified via pip index).
- Worker class: default `sync` is correct for this WSGI Flask app.
- Worker count: 1 until global camera state is refactored. Then 2 (`2 * cpu_cores + 1` formula, but the camera constraint caps it).
- Timeout 120s because MoveNet inference + MJPEG frame generation can be slow.

**Why NOT nginx:alpine (mainline):**
Use `nginx:stable-alpine` (not `nginx:mainline-alpine`). Stable is `1.26.x`, mainline is `1.27.x+`. For a production-targeted app, stable is the right track. `stable-alpine` is 24 MB compressed.

**Why NOT `nginx:stable-alpine-slim`:**
The slim variant (5 MB) removes modules needed for proxying. Use the standard alpine variant.

**Node.js base for build stage:**
`node:22-alpine` — Node 22 is the current LTS. The project's frontend has no `.nvmrc`; Node 22 is compatible with npm that ships with Vite 6 and React 19.

**Confidence:** HIGH for nginx SPA pattern and streaming config (verified via nginx docs and known MJPEG/SSE proxy requirements). HIGH for gunicorn version (verified pip). MEDIUM for streaming proxy behavior (SSE + nginx interaction is well-documented, but behavior with gunicorn sync workers and long-lived connections should be tested).

---

## Recommended Stack Summary

### Frontend (existing, additions only)

| Package | Version | Purpose |
|---------|---------|---------|
| `tailwindcss` | `^4.3.0` | Utility CSS (ADD) |
| `@tailwindcss/vite` | `^4.3.0` | Vite plugin for Tailwind v4 (ADD) |
| `shadcn` (CLI) | `^4.7.0` | Component scaffolding (ADD) |
| `lucide-react` | `^1.16.0` | Icons for shadcn components (ADD) |
| `class-variance-authority` | `^0.7.1` | CVA variant utility (ADD) |
| `clsx` | `^2.1.1` | Class merging (ADD) |
| `tailwind-merge` | `^3.6.0` | Tailwind conflict resolution (ADD) |
| `tw-animate-css` | `^1.4.0` | shadcn animation utilities (ADD) |
| `@types/node` | `^25.9.1` | Path alias types (ADD) |
| `@auth0/auth0-react` | — | REMOVE — dead dead code |

### Backend (additions to existing conda/pip)

| Package | Version | Purpose |
|---------|---------|---------|
| `pydantic` | `2.13.4` | Input validation (ADD) |
| `email-validator` | `2.3.0` | EmailStr support for pydantic (ADD) |
| `gunicorn` | `26.0.0` | Production WSGI server (ADD) |
| `flask-cors` | `6.0.2` | Upgrade from `3.0.10` (UPGRADE) |
| `opencv-python-headless` | `4.10.0.84` | Docker-only replacement for `opencv` (DOCKER ONLY) |

### Infrastructure

| Component | Image / Tool | Version |
|-----------|-------------|---------|
| Backend container | `python:3.10-slim-bookworm` | latest slim |
| Frontend build | `node:22-alpine` | LTS |
| Frontend serve | `nginx:stable-alpine` | stable-alpine |
| Database (dev) | `mongo:7.0` | 7.0 LTS |
| WSGI server | `gunicorn` | `26.0.0` |

---

## What NOT to Use (Anti-Recommendations)

| Candidate | Verdict | Reason |
|-----------|---------|--------|
| Tailwind CSS v3 | AVOID for new setup | shadcn/ui defaults to v4 for new Vite projects; no benefit to v3 here |
| `@tailwindcss/postcss` | AVOID | This is the Next.js/non-Vite adapter; breaks with `@tailwindcss/vite` |
| Alpine Linux base (for backend) | AVOID | TF 2.19 wheels require glibc; musl-libc in Alpine causes binary incompatibility |
| `tensorflow/tensorflow:2.19.0` as final image | AVOID | ~580 MB compressed; includes GPU/Jupyter/TensorBoard bloat; use slim Python instead |
| micromamba Docker base | AVOID for Docker | Unnecessary complexity; pip into a venv is simpler and produces a leaner image |
| `opencv-python` (non-headless) | AVOID in Docker | GUI display libs are unused in server container; headless variant saves ~50 MB |
| `nginx:stable-alpine-slim` | AVOID | Missing proxy modules needed for `proxy_pass` |
| `mongo:latest` | AVOID | Non-deterministic; pin to `mongo:7.0` for reproducibility |
| `mongo:8.0` | AVOID NOW | Not yet validated against Atlas free tier version used in prod |
| Flask-Talisman (CSP headers) | DEFER | Will break MJPEG/SSE streams without careful exemption config; add in a dedicated security phase |
| gunicorn `--workers > 1` (now) | DEFER | Global `cam`/`exercise` state makes multi-worker unsafe until camera registry refactor is done |
| marshmallow / cerberus | AVOID | pydantic v2 supersedes both in type safety and ecosystem adoption |
| `styled-components` / `@emotion` | AVOID | Mixing CSS-in-JS with Tailwind creates two competing styling systems |

---

## Installation Commands

```bash
# Frontend — add to existing project
npm install tailwindcss @tailwindcss/vite lucide-react \
  class-variance-authority clsx tailwind-merge tw-animate-css
npm install -D @types/node

# Remove dead Auth0 dependency
npm uninstall @auth0/auth0-react

# Initialize shadcn (run once in frontend/)
npx shadcn@latest init -t vite

# Backend — add to pip requirements
pip install pydantic==2.13.4 email-validator==2.3.0 gunicorn==26.0.0
pip install flask-cors==6.0.2  # upgrade from 3.0.10
```

---

## Sources

- shadcn/ui Vite installation: `https://ui.shadcn.com/docs/installation/vite` (via Context7 `/llmstxt/ui_shadcn_llms_txt`)
- shadcn/ui dark mode Vite: `https://github.com/shadcn-ui/ui/blob/main/apps/v4/content/docs/dark-mode/vite.mdx`
- shadcn/ui Tailwind v4 changelog: `https://github.com/shadcn-ui/ui/blob/main/apps/v4/content/docs/(root)/tailwind-v4.mdx`
- gunicorn Docker guide: `https://github.com/benoitc/gunicorn/blob/master/docs/content/guides/docker.md`
- Docker Python multi-stage: `https://docs.docker.com/guides/python/containerize`
- Docker Compose healthcheck: `https://docs.docker.com/reference/compose-file/services`
- Flask-CORS docs: `https://github.com/corydolphin/flask-cors/blob/main/README.rst`
- Flask-Login session protection: `https://github.com/maxcountryman/flask-login/blob/main/docs/index.rst`
- pydantic EmailStr: `https://github.com/pydantic/pydantic/blob/main/docs/`
- nginx try_files: `https://nginx.org/en/docs/http/ngx_http_core_module.html`
- nginx upstream proxy: `https://nginx.org/en/docs/http/ngx_http_upstream_module.html`
- Package versions verified via npm registry (2026-05-19): tailwindcss `4.3.0`, shadcn `4.7.0`, lucide-react `1.16.0`
- Package versions verified via pip index (2026-05-19): gunicorn `26.0.0`, pydantic `2.13.4`, flask-cors `6.0.2`, email-validator `2.3.0`
- Docker Hub image tags verified (2026-05-19): `tensorflow/tensorflow:2.19.0` (active), `mongo:7.0` (active), `nginx:stable-alpine` (24 MB), `python:3.10-slim-bookworm` (42 MB)
