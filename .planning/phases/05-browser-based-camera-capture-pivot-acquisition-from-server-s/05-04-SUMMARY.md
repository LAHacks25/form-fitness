---
phase: 05-browser-based-camera-capture
plan: "04"
subsystem: infra
tags: [nginx, docker, websocket, arm64, docs]
dependency_graph:
  requires: [05-01, 05-02, 05-03]
  provides: [nginx-ws-proxy, docker-arm64-backend, docs-updated]
  affects: [frontend/nginx/nginx.conf, docker-compose.yml, README.md]
tech_stack:
  added: []
  patterns: [nginx-ws-upgrade-proxy, docker-platform-pin]
key_files:
  modified:
    - frontend/nginx/nginx.conf
    - docker-compose.yml
    - README.md
decisions:
  - "Connection \"upgrade\" replaces Connection \"\" in nginx /api/ block (SSE-era directive incompatible with WS upgrade)"
  - "platform: linux/arm64 pins native ARM64 TF wheel on Apple Silicon — avoids QEMU AVX crash"
  - "macOS camera limitation docs removed — Phase 5 browser-capture path makes host-run-backend unnecessary"
metrics:
  duration: "9m"
  completed: "2026-05-27T19:43:57Z"
  tasks_completed: 2
  tasks_total: 3
  files_modified: 3
---

# Phase 5 Plan 04: Docker + nginx WS Wire-up Summary

nginx WS proxy headers fixed (`Connection "upgrade"` replaces SSE-era `Connection ""`), backend service pinned to `platform: linux/arm64` in docker-compose, and macOS camera limitation docs replaced with browser-capture workflow.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Add WS upgrade headers to nginx /api/ block | cf8b2f2 | frontend/nginx/nginx.conf |
| 2 | Enable backend in docker-compose with platform linux/arm64 + update docs | db2aa6d | docker-compose.yml, README.md |
| 3 | End-to-end docker compose smoke test | — | AWAITING HUMAN VERIFY |

## What Was Built

### Task 1: nginx WS Upgrade Headers

`frontend/nginx/nginx.conf` `/api/` block: replaced `proxy_set_header Connection "";` (SSE-era, written for MJPEG/EventSource paths) with the WebSocket upgrade pair required by nginx's WS proxying protocol:

```nginx
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection "upgrade";
```

The `proxy_http_version 1.1;`, `proxy_buffering off;`, `proxy_cache off;`, `proxy_read_timeout 3600s;`, and `proxy_send_timeout 3600s;` directives were kept unchanged. The comment above the Connection directive was updated to document the change and cite Pitfall 1 (Phase 5 research). Without this fix the WS upgrade handshake fails silently and the browser receives a non-101 response from nginx.

### Task 2: docker-compose ARM64 Platform + Docs

`docker-compose.yml` backend service now has:
```yaml
platform: linux/arm64
```
This pins TensorFlow 2.19's native `manylinux_2_17_aarch64` wheel on Apple Silicon. Without this pin, QEMU emulates x86-64 but cannot emulate AVX instructions required by the AMD64 TF wheel, causing the backend to crash on import with "Illegal instruction" (Pitfall 4).

Top-of-file comment replaced: the "IMPORTANT — macOS camera limitation" block (which directed users to run the backend on the host) was replaced with a note that the browser captures the webcam and the backend never opens `/dev/video*`.

Mongo `ports:` comment updated: the `127.0.0.1:27017:27017` mapping is now described as a local debugging convenience — no longer required for camera dev.

`README.md`: the entire "Docker and macOS — Camera Limitation" section with the 3-terminal host-run workflow was replaced with a "Running the full stack" section documenting `docker compose up --build` as the single command for both macOS and Linux, with a note on the browser-capture architecture and Apple Silicon platform pinning.

## Verification

### Automated Checks Passed

- `grep 'proxy_set_header Upgrade' frontend/nginx/nginx.conf` — FOUND
- `grep 'proxy_set_header Connection "upgrade"' frontend/nginx/nginx.conf` — FOUND
- `grep -q 'proxy_set_header Connection ""' frontend/nginx/nginx.conf` — NOT FOUND (good)
- `grep -q "platform: linux/arm64" docker-compose.yml` — FOUND
- `grep -q "platform: linux/amd64" docker-compose.yml` — NOT FOUND (good)
- `docker compose config` — exits 0; rendered backend service includes `platform: linux/arm64`
- README.md no longer contains "run the backend on host" — CONFIRMED

## Task 3: Manual E2E Smoke Test (AWAITING HUMAN)

Task 3 is a `checkpoint:human-verify` gate — live webcam interaction through a browser cannot be scripted. The human must run:

### Pre-requisites

```bash
cp backend/.env.example backend/.env  # ensure SECRET_KEY is set
```

### Steps

1. From the repo root: `docker compose up --build`
2. Wait for all three services (mongo, backend, frontend) to reach healthy status. Backend startup may take 60–90 seconds. Backend logs must show NO "Downloading"/"tfhub.dev" fetch and NO "Illegal instruction"/"Bus error" (ARM64 native, Pitfall 4).
3. Open `http://localhost` in Chrome, log in (or sign up).
4. Dashboard → pick an exercise (e.g. Pushups) → click "Start Camera".
   - Confirm the browser's NATIVE camera-permission prompt appears (SC-1).
5. Grant permission. Confirm:
   - Live video renders
   - Green skeleton overlay tracks and aligns with your body (no drift — D-11 padding undo)
   - Rep counter increments
   - Grade badge updates (SC-3, SC-4)
6. DevTools → Network: confirm the `/api/pose` request shows status **101** (WS upgrade succeeded through nginx — DOCK-04).
7. Latency feel: feed should be responsive, comparable to the prior MJPEG baseline (SC-5).
8. Permission-denied (D-07): in a fresh tab, block camera permission, click Start Camera, confirm inline "Camera access needed" state + working Retry button — NOT a toast, NOT a blank screen.
9. Reconnect (D-06): with a workout running, `docker compose stop backend` then `docker compose start backend`; confirm VideoCard shows "Connection lost / reconnecting", the rep counter does NOT reset, then streaming resumes.

### Resume Signal

Type **"approved"** if the full stack runs and pose detection works end-to-end (SC-1..SC-5 + D-06/D-07 confirmed), or describe what failed (e.g., WS 101 not seen, skeleton drift, TF illegal-instruction, reps reset on reconnect).

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None — this plan modifies configuration files and documentation only. No UI components or data-wiring code was introduced.

## Threat Flags

No new security surface introduced. Changes are limited to:
- nginx hop-by-hop header forwarding (documented in plan threat model as T-05-13)
- `platform:` YAML key in docker-compose (selects arch of existing pinned image — T-05-SC)
- Documentation updates

## Self-Check: PASSED

- `frontend/nginx/nginx.conf` — file exists, contains WS upgrade headers, `Connection ""` removed
- `docker-compose.yml` — file exists, `platform: linux/arm64` present, `docker compose config` exits 0
- `README.md` — file exists, old camera limitation section removed, `docker compose up --build` documented
- Commits cf8b2f2 and db2aa6d exist in git log
