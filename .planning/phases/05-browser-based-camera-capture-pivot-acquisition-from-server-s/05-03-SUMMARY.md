---
phase: 05-browser-based-camera-capture
plan: "03"
subsystem: backend/cleanup
tags: [opencv-removal, camera-service, gunicorn, camera-blueprint, cleanup]
dependency_graph:
  requires:
    - "05-01 (WS route + sock wiring must exist before old path removed)"
    - "05-02 (frontend must stop calling legacy endpoints before backend deletes them)"
  provides:
    - "No cv2.VideoCapture anywhere in backend live path (SC-2)"
    - "No CAMERA_INDEX config/env anywhere in backend (SC-1)"
    - "Deleted MJPEG/SSE/send_string/stop_camera endpoints (D-02)"
    - "CameraService reduced to threading.Lock() stub (D-03)"
    - "gunicorn threads=8, device-lock rationale removed"
  affects:
    - "backend/app/__init__.py (old wiring removed)"
    - "backend/app/blueprints/ (camera.py deleted)"
    - "backend/app/services/camera_service.py (rewritten as stub)"
    - "backend/config.py (CAMERA_INDEX deleted)"
    - "backend/gunicorn.conf.py (rationale + threads updated)"
    - "backend/.env (CAMERA_INDEX comment removed)"
tech_stack:
  added: []
  patterns:
    - "CameraService as threading.Lock() namespace stub (no device state)"
    - "gunicorn gthread with threads=8 for WS connection-per-thread model"
key_files:
  created: []
  modified:
    - backend/app/__init__.py
    - backend/app/services/camera_service.py
    - backend/config.py
    - backend/gunicorn.conf.py
    - backend/.env
  deleted:
    - backend/app/blueprints/camera.py
decisions:
  - "app.perceiver was NOT removed by Plan 01 (per 05-01-SUMMARY: kept-until-Plan-03); removed here as part of Task 1"
  - "CAMERA_INDEX .env comment cleaned up (SC-1 grep sweep) — Rule 1 auto-fix"
  - "CameraService retained as stub (not deleted) per plan: reserved for future per-user session metadata"
metrics:
  duration: "~10 minutes"
  completed: "2026-05-27"
  tasks_completed: 3
  tasks_total: 3
  files_created: 0
  files_modified: 5
  files_deleted: 1
---

# Phase 5 Plan 03: Remove Server-Side OpenCV Acquisition Path Summary

**One-liner:** Deleted MJPEG/SSE/camera HTTP endpoints, stripped CameraWorker + cv2.VideoCapture from camera_service, removed CAMERA_INDEX config, and updated gunicorn rationale — WS-only backend confirmed booting.

## What Was Built

Removed the superseded server-side OpenCV acquisition path after Wave 1 (Plans 01+02) established the WS endpoint as the live path and removed the frontend calls to the legacy endpoints.

**Files deleted:**
- `backend/app/blueprints/camera.py` — all four legacy routes gone (D-02: T-05-10 mitigated)

**Files rewritten:**
- `backend/app/services/camera_service.py` — from 179-line device-polling class to 20-line stub with no cv2, no CameraWorker, no device state (SC-2, D-03: T-05-12 mitigated)

**Files modified:**
- `backend/app/__init__.py` — removed camera_bp, CameraService, app.camera_service, app.perceiver imports/assignments; WS wiring (sock, pose_ws, movenet_module, exercise_map) untouched
- `backend/config.py` — CAMERA_INDEX line + 3-line comment deleted (SC-1)
- `backend/gunicorn.conf.py` — comment block rewritten (device-lock rationale removed); threads 4→8 (T-05-11 max_requests=0 kept)
- `backend/.env` — CAMERA_INDEX commented-out lines removed (SC-1 grep sweep cleanup)

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Remove camera_bp/CameraService/CAMERA_INDEX wiring from create_app and config | ef36680 | backend/app/__init__.py, backend/config.py |
| 2 | Delete MJPEG/SSE/session endpoints and strip CameraWorker from camera_service | fcf66d1 | backend/app/blueprints/camera.py (deleted), backend/app/services/camera_service.py |
| 3 | Update gunicorn.conf.py rationale (device-lock constraint removed) | bff51dc | backend/gunicorn.conf.py |
| — | SC-1 cleanup: remove CAMERA_INDEX from backend/.env | 9554592 | backend/.env |

## Key Decisions

### app.perceiver status from Plan 01
Per `05-01-SUMMARY.md` decision: "app.perceiver kept until Plan 03 (Wave 2) — camera_bp still references it; removing it now would break old path before Plan 03 tears it down." Confirmed `app.perceiver` was still in `__init__.py` at the start of this plan. Removed in Task 1 along with `app.camera_service`.

### CameraService retained as stub (not deleted)
The plan specified retaining `CameraService` as a namespace stub for potential future per-user session metadata. The class now has only `__init__(self)` with a `threading.Lock()` and a docstring. No Flask imports (REF-04 constraint maintained).

### .env cleanup (Rule 1 auto-fix)
The plan's SC-1 verify (`grep -rn "CAMERA_INDEX" backend/`) found commented-out lines in `backend/.env`. These were documentation hints for the old server-side webcam path. Removed to satisfy the SC-1 grep check cleanly.

## Security Mitigations Applied (from Threat Register)

| Threat | Mitigation | Verified |
|--------|-----------|---------|
| T-05-10 (EoP: leftover camera endpoints) | camera.py deleted; all four endpoints gone | grep returns no matches |
| T-05-11 (DoS: worker recycling) | max_requests=0 retained in gunicorn.conf.py | grep confirms |
| T-05-12 (Tampering: orphaned cv2.VideoCapture) | cv2.VideoCapture and device-polling class fully removed from backend/app/ | grep returns no matches (SC-2) |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] CAMERA_INDEX remained in backend/.env**
- **Found during:** Post-task verification sweep (`grep -rn "CAMERA_INDEX" backend/`)
- **Issue:** Two commented-out CAMERA_INDEX lines in `backend/.env` caused the SC-1 grep check to fail
- **Fix:** Removed the 4-line webcam device index comment block from `.env`
- **Files modified:** `backend/.env`
- **Commit:** 9554592

## Known Stubs

The `CameraService` class in `backend/app/services/camera_service.py` is intentionally a stub. It is not used by any live code path — its only purpose is as a namespace reservation. No data flows through it to the UI. This stub is documented in the plan as the intended shape.

## Threat Flags

No new threat surface introduced. This plan exclusively removes attack surface (T-05-10 mitigated by deletion of four unauthenticated-reachable stream endpoints).

## Self-Check: PASSED

- backend/app/blueprints/camera.py: DELETED (confirmed `! test -f` passes)
- backend/app/services/camera_service.py: FOUND (class CameraService stub, no cv2 import)
- backend/config.py: FOUND (no CAMERA_INDEX)
- backend/app/__init__.py: FOUND (no camera_bp, no app.camera_service, no app.perceiver; pose_ws import + movenet_module intact)
- backend/gunicorn.conf.py: FOUND (threads=8, max_requests=0, no VideoCapture reference)
- Commits: ef36680 (Task 1), fcf66d1 (Task 2), bff51dc (Task 3), 9554592 (SC-1 cleanup): all verified in git log
- App boots WS-only: conda run -n lahax python boot test → "OK WS-only app boots"
- SC-1 (no CAMERA_INDEX): PASS
- SC-2 (no cv2.VideoCapture): PASS
- D-01 (no camera_bp): PASS
- D-02 (no deleted endpoint refs): PASS
- D-03 (no CameraWorker): PASS
