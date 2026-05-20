---
phase: 03-containerization
plan: 03-03
plan_title: Compose + Env + Docs
wave: 3
depends_on: [03-01, 03-02]
requirements_completed: [DOCK-05, DOCK-06, DOCK-07, DOCK-08]
key_files_created:
  - docker-compose.yml
  - .env.example
  - backend/.env.example
  - frontend/.env.example
key_files_modified:
  - README.md
  - .gitignore
key_decisions:
  - "Named mongo_data volume (survives down/up; only down -v wipes it)"
  - "Only frontend publishes :80; backend (8000) + mongo (27017) internal to app_network"
  - "NO device-passthrough block — macOS /dev/video* limitation documented, not worked around"
  - "MONGO_URI supplied via backend/.env (env_file) so the same var name works for Atlas (host dev) and local mongo (compose)"
  - ".gitignore now ignores real .env files but keeps .env.example templates (negation rule)"
duration: ~10 minutes
completed: 2026-05-20
---

# Plan 03-03 Summary — Compose + Env + Docs

## What shipped
- `docker-compose.yml` — 3 services (mongo:7.0, backend, frontend); named `mongo_data` volume; healthchecks on mongo + backend; `depends_on: condition: service_healthy` chain (backend→mongo, frontend→backend); internal `app_network` bridge; only frontend publishes `80:80`; backend env via `env_file: ./backend/.env` + inline FLASK_ENV/FLASK_DEBUG/CORS_ORIGINS; no device-passthrough block (DOCK-05)
- `.env.example` (root, minimal), `backend/.env.example` (SECRET_KEY, MONGO_URI, FLASK_ENV, FLASK_DEBUG, CORS_ORIGINS, MOVENET_MODEL_PATH + macOS note), `frontend/.env.example` (VITE_GEMINI_API_URL) (DOCK-06)
- `README.md` — quick-start + "Docker and macOS — Camera Limitation" section (DOCK-08)
- `.gitignore` — ignore real `.env`/`*.env`, keep `.env.example` templates

## Acceptance — all green
| Check | Result |
|---|---|
| mongo:7.0 | ✓ |
| named mongo_data volume (`mongo_data:/data/db`) | ✓ |
| NO `devices:` token | ✓ (0) |
| healthchecks (mongo + backend) | ✓ (2) |
| only frontend publishes :80 | ✓ |
| app_network internal | ✓ |
| backend/.env.example: SECRET_KEY + mongodb://mongo:27017 | ✓ |
| root + frontend .env.example exist | ✓ |
| README macOS camera doc + /dev/video | ✓ |
| .gitignore ignores .env, negates .env.example | ✓ |

## DOCK-07 — one-command bring-up (BLOCKING smoke checkpoint — needs Docker daemon)
The orchestrator has no Docker daemon, so the live smoke is the user's to run. Exact commands:

```bash
cp backend/.env.example backend/.env
# edit backend/.env: set SECRET_KEY (python -c "import secrets; print(secrets.token_hex(32))")
#                     set MONGO_URI=mongodb://mongo:27017/FormFitness
docker compose up --build
```

Then confirm the 5 ROADMAP success criteria:
1. All 3 services reach healthy <60s; app at http://localhost; no compose-log errors
2. `docker compose logs backend | grep -i "download\|tfhub"` returns nothing (MoveNet baked)
3. `docker images | grep form-fitness-backend` shows <1.5 GB
4. Log a workout → `docker compose down && docker compose up` → workout persists (named volume)
5. `curl localhost/api/ping` <1s while a browser has /api/video_feed open (gthread not blocked) — note: camera only works on a Linux host; on macOS this criterion is validated on the host dev stack

## Requirements complete
- DOCK-05: docker-compose.yml with 3 services, named volume, healthchecks, internal network
- DOCK-06: .env.example at root + backend/ + frontend/
- DOCK-07: single `docker compose up` brings up the stack (smoke checkpoint pending user run)
- DOCK-08: README documents the macOS camera limitation
