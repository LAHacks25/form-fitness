---
phase: 03-containerization
plan: 03-01
plan_title: Backend Image + Code Fixes
wave: 1
depends_on: []
requirements_completed: [DOCK-01, DOCK-02, DOCK-09]
key_files_created:
  - backend/requirements.txt
  - backend/gunicorn.conf.py
  - backend/wsgi.py
  - backend/.dockerignore
  - backend/Dockerfile
key_files_modified:
  - backend/app/__init__.py
key_decisions:
  - "tensorflow==2.19.0 (NOT tensorflow-cpu — does not exist on PyPI); opencv-python-headless"
  - "Conditional TLS: MongoClient gets tls params only for mongodb+srv:// URIs; local mongodb:// uses plain MongoClient"
  - "wsgi.py is the gunicorn entrypoint; run.py stays for host dev"
  - "MoveNet baked at build via TFHUB_CACHE_DIR=/app/models (set in BOTH stages — Pitfall 1); no create_app() change"
  - "Dropped libgthread-2.0-0 from runtime apt (not a separate Debian package; part of libglib2.0-0)"
duration: ~10 minutes
completed: 2026-05-20
---

# Plan 03-01 Summary — Backend Image + Code Fixes

## What shipped
- `backend/requirements.txt` — 19 deps, all `==` pinned, `tensorflow==2.19.0` + `opencv-python-headless==4.10.0.84`
- `backend/gunicorn.conf.py` — gthread, workers=1, threads=4, timeout=0, preload_app=True, worker_tmp_dir=/dev/shm, bind 0.0.0.0:8000
- `backend/wsgi.py` — `from app import create_app; app = create_app()`
- `backend/.dockerignore` — excludes .env, __pycache__, tests/, .git
- `backend/Dockerfile` — two-stage python:3.10-slim-bookworm; builder bakes MoveNet via TFHUB_CACHE_DIR + hub.load; runtime copies venv + /app/models, runs as appuser, HEALTHCHECK on /api/ping, CMD gunicorn wsgi:app
- `backend/app/__init__.py` — conditional TLS (only `mongodb+srv://` gets tls=True+certifi; local `mongodb://` uses plain MongoClient)

## Acceptance — all green
| Check | Result |
|---|---|
| `tensorflow==2.19.0` pinned; no `tensorflow-cpu` token | ✓ (0) |
| `opencv-python-headless==4.10.0.84` | ✓ |
| every dep `==` pinned | ✓ (0 unpinned) |
| gunicorn gthread + 4 settled values | ✓ |
| wsgi.py has create_app, no `app.run` token | ✓ (0) |
| .dockerignore excludes .env | ✓ |
| Dockerfile: 2× FROM slim-bookworm, TFHUB ×2, hub.load, COPY model, wsgi:app, /api/ping, USER appuser | ✓ |
| conditional TLS: srv guard + plain MongoClient branch | ✓ |
| `pytest test_security_config.py test_auth_schema.py` | 12 passed |

## Deviation
Dropped `libgthread-2.0-0` from the runtime apt list (research listed it). It is not a standalone Debian package — its symbols live in `libglib2.0-0`, which is already installed. Including it would fail `apt-get install`. The remaining libs (libgl1, libglib2.0-0, libsm6, libxext6, libxrender1) cover OpenCV's runtime needs.

## Not run inline (needs Docker daemon — Plan C smoke checkpoint)
- `docker build ./backend` and the <1.5 GB image-size check
- Actual MoveNet bake (requires outbound HTTPS to tfhub.dev at build time)

## Requirements complete
- DOCK-01: multi-stage Dockerfile + gthread gunicorn config
- DOCK-02: MoveNet baked via TFHUB_CACHE_DIR (no runtime download)
- DOCK-09: requirements.txt with exact `==` pins from environment.yml
