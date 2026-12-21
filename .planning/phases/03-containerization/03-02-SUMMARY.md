---
phase: 03-containerization
plan: 03-02
plan_title: Frontend Image + nginx
wave: 2
depends_on: []
requirements_completed: [DOCK-03, DOCK-04]
key_files_created:
  - frontend/Dockerfile
  - frontend/nginx/nginx.conf
  - frontend/.dockerignore
duration: ~5 minutes
completed: 2026-05-20
---

# Plan 03-02 Summary — Frontend Image + nginx

## What shipped
- `frontend/Dockerfile` — node:22-alpine build stage (`npm ci --prefer-offline` + `npm run build`) → nginx:stable-alpine runtime; copies `/app/dist` to `/usr/share/nginx/html`; copies nginx.conf; HEALTHCHECK `wget -qO- localhost:80/` (DOCK-03)
- `frontend/nginx/nginx.conf` — `server` on :80; SPA `try_files $uri $uri/ /index.html`; gzip; `/api/` reverse proxy to `http://backend:8000` with `proxy_buffering off`, `proxy_read_timeout 3600s`, `proxy_send_timeout 3600s`, `proxy_http_version 1.1`, cleared `Connection ""` header — keeps MJPEG + SSE streams alive (DOCK-04)
- `frontend/.dockerignore` — excludes node_modules, dist, .env, .git

## Acceptance — all green
| Check | Result |
|---|---|
| node:22-alpine build + nginx:stable-alpine runtime | ✓ |
| npm ci + npm run build | ✓ |
| COPY --from=builder /app/dist | ✓ |
| proxy_buffering off | ✓ |
| proxy_read_timeout 3600s | ✓ |
| proxy_http_version 1.1 | ✓ |
| cleared Connection header | ✓ |
| try_files SPA fallback | ✓ |
| proxy_pass http://backend:8000 | ✓ |

## Requirements complete
- DOCK-03: multi-stage frontend image (node build → nginx serve)
- DOCK-04: nginx reverse proxy with streaming-safe config for MJPEG/SSE

## Not run inline (smoke checkpoint)
`docker build ./frontend` (npm ci needs the committed package-lock.json — present).
