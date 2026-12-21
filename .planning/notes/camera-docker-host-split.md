---
title: "Camera + Docker: why the backend runs on the host"
date: 2026-05-26
context: Explored during /gsd-explore — understanding container/camera interaction and whether full local Dockerization is possible.
---

# Camera + Docker: why the backend runs on the host

## The constraint

**Docker Desktop on macOS cannot pass the Mac camera into a container.** Containers run inside a
Linux VM; the Mac camera is an AVFoundation device. There is no `/dev/video0` on the macOS host to
forward, and no Docker passthrough mechanism for it (no flag, no `privileged`, no `devices:` trick
works). This is a hard platform limitation, not a project bug.

## Current architecture (the split)

| Piece | Where it runs | Touches camera? |
|---|---|---|
| `mongo` | Docker (compose) | No |
| `frontend` (Vite → nginx) | Docker (compose) | No |
| `backend` (Flask + OpenCV + MoveNet) | **Host** (`cd backend && python run.py`) | **Yes** — `cv2.VideoCapture(0)` |

`docker-compose.yml` (lines 4–8) documents this intentionally: it is the **Linux deployment target +
local dev for non-camera features**. On macOS, the backend is run on the host so OpenCV can reach the
camera.

Supporting decisions this constraint drove:
- `gunicorn.conf.py` pins `workers=1` — only one process can hold the single camera device.
- `7702bfa` opens `VideoCapture` in the **request thread**, not a daemon thread (macOS GStreamer
  OpenCV build can't reliably open the device from a freshly spawned daemon thread).

## How the feed flows today

```
Mac camera → cv2.VideoCapture(0) [backend, host] → MoveNet pose → JPEG
  → /api/video_feed (MJPEG multipart)        → <img> in VideoCard.tsx
  → /api/exercise_data_stream (SSE)          → EventSource in useExerciseStream.ts
```

## "Will full local `docker compose up` (incl. camera) work?"

Not as-is on macOS — see the constraint above. The only clean path is to **move capture into the
browser** (`getUserMedia` → ship frames over WebSocket → containerized backend runs MoveNet → returns
keypoints/metrics). That removes the device dependency entirely and works identically on macOS and
Linux. The MoveNet/grading logic is untouched; only the acquisition + transport layer flips. See the
browser-capture pivot idea if/when one-command Docker or a clean Linux deploy becomes a priority.

## Key files

- `docker-compose.yml` — services + the "no camera passthrough" comment
- `backend/app/services/camera_service.py` — `CameraWorker` / `CameraService`
- `backend/app/blueprints/camera.py` — `/api/video_feed`, `/api/exercise_data_stream`, `/api/send_string`, `/api/stop_camera`
- `backend/gunicorn.conf.py` — `workers=1`, `gthread`, `timeout=0`
- `frontend/src/components/dashboard/VideoCard.tsx` — MJPEG `<img>` viewer
- `frontend/src/hooks/useExerciseStream.ts` — SSE consumer
