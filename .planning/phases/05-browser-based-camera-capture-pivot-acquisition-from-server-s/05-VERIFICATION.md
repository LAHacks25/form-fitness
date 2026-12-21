---
phase: 05-browser-based-camera-capture-pivot-acquisition-from-server-s
verified: 2026-05-27T13:20:00Z
status: human_needed
score: 4/5 must-haves verified (SC-1..SC-4 verified statically; SC-3/SC-5 require live runtime)
overrides_applied: 0
gaps: []
human_verification:
  - test: "Full-stack e2e: docker compose up --build on macOS, open http://localhost, start a workout"
    expected: "Browser native camera-permission prompt appears; live video renders; green skeleton overlay tracks body; rep counter increments; form grade badge updates; DevTools Network shows /api/pose with status 101"
    why_human: "Requires live webcam + Docker runtime; cannot be scripted from static inspection. Covers SC-3 end-to-end and SC-4 runtime correctness."
  - test: "Permission-denied inline state (D-07): block camera permission in browser, click Start Camera"
    expected: "VideoCard transitions to camera-denied state showing 'Camera access needed' message with a Retry button — NOT a toast, NOT a blank screen"
    why_human: "Requires denying OS/browser camera permission interactively; not scriptable in CI."
  - test: "Reconnect rep-total preservation (D-06): start a workout, accumulate reps, kill/restart backend, observe rep counter and WS reconnect"
    expected: "VideoCard shows 'Connection lost / reconnecting' scrim; rep counter does NOT reset to 0; streaming resumes after reconnect with rep total preserved"
    why_human: "Requires live container manipulation (docker compose stop/start backend); runtime WS state machine behavior."
  - test: "Perceived latency (SC-5): compare live feed feel vs prior MJPEG baseline"
    expected: "Feed feels responsive; skeleton overlay updates in real-time at usable fps"
    why_human: "Subjective responsiveness cannot be measured by static analysis; spike 001 validated the baseline but runtime verification is required."
---

# Phase 5: Browser-Based Camera Capture Verification Report

**Phase Goal:** Move live camera acquisition from server-side OpenCV (cv2.VideoCapture) into the browser via getUserMedia(), streaming JPEG frames to the backend over WebSocket for MoveNet pose processing. The backend never touches a webcam device — enabling Docker containerization + cloud deploy. Existing MoveNet inference and exercise grading/rep logic are preserved; only the acquisition + transport layer is rewritten.

**Verified:** 2026-05-27T13:20:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths (Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| SC-1 | Starting a workout triggers getUserMedia(); no server-side device index | VERIFIED | `navigator.mediaDevices.getUserMedia()` called in VideoCard.tsx line 295; `CAMERA_INDEX` absent from config.py and entire backend/app/; no DeviceIndex in docker-compose.yml |
| SC-2 | Backend contains no cv2.VideoCapture in the live path; receives frames over WS and returns keypoints + metrics | VERIFIED | `grep -rn "cv2.VideoCapture" backend/app/` — no results; `/api/pose` registered via flask-sock; pose_ws.py decodes JPEG with cv2.imdecode (correct, not VideoCapture), runs exercise.process(), returns keypoints+grade+reps JSON; app boots and `/api/pose` is in url_map |
| SC-3 | Full stack runs in Docker with `docker compose up` on macOS; pose detection works end-to-end | UNCERTAIN (static checks PASS) | docker-compose.yml: backend service enabled, `platform: linux/arm64` pinned, healthcheck present, `docker compose config` exits 0; nginx WS upgrade headers present. Runtime e2e requires human verification. |
| SC-4 | Rep counting + form grading remain correct; frame ordering preserved (no regressions) | VERIFIED (static) | 8-byte LE frame-id header echoed back in every reply (pose_ws.py lines 79, 98); CR-02 fix confirmed: VideoCard fires `onConnectionChange(false)` on WS close BEFORE scheduling reconnect (line 263), `onConnectionChange(true)` on WS open (line 216); dashboard wires this to `ingestMetrics` with real `connected` state (dashboard.tsx lines 54–70, 82–86); `useWorkoutSession` resets `prevConnectionRepsRef` on false→true boundary (useWorkoutSession.ts lines 82–84); CR-03 fix confirmed: `inFlightRef.current = 0` in `ws.onopen` (VideoCard.tsx line 214); 42/42 frontend tests pass |
| SC-5 | Live feed feels responsive (perceived latency comparable to MJPEG) | UNCERTAIN (runtime only) | Spike 001 validated WS round-trip as responsive; 24fps capture loop, MAX_IN_FLIGHT=2, JPEG quality 0.6 locked in D-10. Cannot verify perceived latency without a live session. |

**Score: 3/5 truths statically verified; 4/5 pass static + prior spike evidence; 2 items require human runtime verification**

---

## Blocker Review Fixes (CR-01, CR-02, CR-03)

The 05-REVIEW.md identified 3 BLOCKER findings. All three are confirmed FIXED in the codebase:

| Finding | Fix Required | Verified Fix |
|---------|-------------|--------------|
| CR-01: WS text-frame guard missing | `if not isinstance(msg, (bytes, bytearray)) or len(msg) < 8: ws.send(...); continue` | CONFIRMED — pose_ws.py lines 72–74 |
| CR-02: Cumulative reps regress to 0 on reconnect | VideoCard fires `onConnectionChange(false/true)`; dashboard passes real `connected` state to `ingestMetrics` | CONFIRMED — VideoCard.tsx lines 216, 263; dashboard.tsx lines 54–88 |
| CR-03: inFlightRef not reset on reconnect | `inFlightRef.current = 0` in `ws.onopen` | CONFIRMED — VideoCard.tsx line 214 |

---

## Warning Review Fixes (WR-01..WR-04)

| Finding | Fix Status |
|---------|-----------|
| WR-01: Dead cumulativeRepsRef in VideoCard | FIXED — VideoCard no longer has `cumulativeRepsRef` or dead accumulator; `onMetrics` forwards raw `serverReps` only |
| WR-03: Reconnect uses stale exercise name | FIXED — `exerciseRef` pattern implemented (VideoCard.tsx lines 142–143); `connectWS` reads `exerciseRef.current` at call time (line 201) |
| WR-04: `connectWS` deps array incorrect | FIXED — `captureAndSend` removed from `connectWS` deps; exerciseName resolved via ref (line 285) |
| WR-02: keypoints shape not validated | PARTIALLY addressed — guard checks `keypoints.length > 0` (line 242); per-row shape guard not added (minor, not a blocker) |
| WR-05: handleRetry async teardown race | NOT explicitly addressed — still calls `stopStream()` then `handleStart()` synchronously (lines 358–361). Risk is reduced by CR-03 fix (inFlightRef reset in onopen), but per-connection identity guard in onmessage is not present |
| WR-06: CameraService stub has unused lock | NOT fixed — camera_service.py still has `self._lock = threading.Lock()` with no consumer; acknowledged as dead code |

WR-05 and WR-06 are warnings, not blockers. They do not prevent the phase goal from being achieved.

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `backend/app/blueprints/pose_ws.py` | WS endpoint: auth gate + per-conn Perceiver + frame-id protocol + JPEG decode + reply | VERIFIED | 105-line file; all required elements present and substantive |
| `backend/app/extensions.py` | flask-sock Sock singleton | VERIFIED | `sock = Sock()` at line 9 |
| `backend/app/__init__.py` | WS wiring: sock.init_app, movenet_module, exercise_map, pose_ws import; no camera_bp/camera_service/perceiver | VERIFIED | All Phase 5 wiring present; old camera path fully removed |
| `backend/config.py` | No CAMERA_INDEX | VERIFIED | Only SECRET_KEY, MONGO_URI, DEBUG, MOVENET_MODEL_PATH, session cookie settings |
| `backend/gunicorn.conf.py` | worker_class=gthread, threads=8, timeout=0, max_requests=0 | VERIFIED | All required values confirmed |
| `frontend/src/components/dashboard/VideoCard.tsx` | getUserMedia + canvas capture + WS client + padding-aware skeleton overlay + D-07 camera-denied state | VERIFIED | Full 495-line rewrite; all required behaviors implemented |
| `frontend/src/hooks/useWorkoutSession.ts` | Cumulative rep accumulator with D-06 boundary detection | VERIFIED | 110-line hook; delta math correct; connection boundary detection works |
| `frontend/src/pages/dashboard.tsx` | Wires VideoCard onMetrics + onConnectionChange to useWorkoutSession | VERIFIED | `handleConnectionChange` and `handleMetrics` correctly feed the hook |
| `frontend/nginx/nginx.conf` | WS upgrade headers: `Upgrade $http_upgrade` + `Connection "upgrade"` | VERIFIED | Both headers present at lines 53–54; old `Connection ""` removed |
| `docker-compose.yml` | backend service enabled, platform: linux/arm64, healthcheck | VERIFIED | All present; `docker compose config` exits 0 |
| `README.md` | macOS camera limitation section removed; docker compose up --build documented | VERIFIED | Old 3-terminal host-run workflow replaced with Phase 5 browser-capture docs |
| `backend/app/blueprints/camera.py` | DELETED | VERIFIED | File does not exist; `ls backend/app/blueprints/` confirms only auth.py, main.py, pose_ws.py, workout.py |
| `frontend/src/hooks/useExerciseStream.ts` | DELETED | VERIFIED | File does not exist in hooks directory |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| VideoCard.tsx | /api/pose | `new WebSocket(wsUrl)` | VERIFIED | Single WebSocket owner confirmed; only one `new WebSocket` in all of `src/` |
| VideoCard.tsx | useWorkoutSession | `onMetrics` callback | VERIFIED | dashboard.tsx wires `handleMetrics` → `ingestMetrics` |
| VideoCard.tsx | useWorkoutSession (D-06) | `onConnectionChange` callback | VERIFIED | dashboard.tsx `handleConnectionChange` → `ingestMetrics` with real `connected` state |
| pose_ws.py | MoveNet | `Perciever(current_app.movenet_module)` | VERIFIED | Per-connection isolation; movenet_module set in create_app() |
| pose_ws.py | exercise.process() | `exercise_cls(perceiver).process(bgr)` | VERIFIED | exercise_map lookup → instantiate → process |
| nginx /api/ block | backend:8000 | WS upgrade proxy | VERIFIED | `Upgrade $http_upgrade` + `Connection "upgrade"` + `proxy_http_version 1.1` present |
| docker-compose backend | linux/arm64 | `platform: linux/arm64` | VERIFIED | Prevents QEMU AVX crash on Apple Silicon |

---

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| VideoCard.tsx | keypoints, grade, reps | WS `onmessage` → `d = JSON.parse(ev.data)` | Yes — data flows from server MoveNet inference | FLOWING |
| useWorkoutSession.ts | cumulativeReps | `ingestMetrics(update)` → delta accumulation | Yes — fed by VideoCard onMetrics callback | FLOWING |
| dashboard.tsx | session.cumulativeReps | `useWorkoutSession(streamActive, ...)` | Yes — driven by real WS metrics | FLOWING |
| pose_ws.py reply | keypoints, grade, reps | `perceiver.keypoints[0,0].tolist()`, `result.get('grade')`, `result.get('reps')` | Yes — real MoveNet inference output | FLOWING |

---

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| App boots + /api/pose registered | `python -c "from app import create_app; app=create_app(); print([str(r) for r in app.url_map.iter_rules()])"` | `/api/pose` in url_map | PASS |
| No cv2.VideoCapture in live path | `grep -rn "cv2.VideoCapture" backend/app/` | No output | PASS |
| No CAMERA_INDEX anywhere in backend | `grep -rn "CAMERA_INDEX" backend/` | No output | PASS |
| nginx WS headers present | `grep "proxy_set_header Upgrade\|Connection .upgrade" nginx.conf` | Both found | PASS |
| docker-compose valid + platform pin | `docker compose config` exits 0; `platform: linux/arm64` present | OK | PASS |
| Frontend build passes | `npm run build` (tsc+vite) | Reported passing (user-provided) | PASS |
| Frontend tests 42/42 | `npx vitest run` | 42 passed, 11 files | PASS |
| Backend non-camera tests pass | `pytest` excluding stale camera test files | 35/35 pass | PASS |
| inFlightRef reset in ws.onopen (CR-03) | grep `inFlightRef.current = 0` in VideoCard.tsx | Found at lines 214 and 290 | PASS |
| onConnectionChange fires on open + close (CR-02) | grep `onConnectionChange` calls in VideoCard.tsx | Lines 216 (open/true) and 263 (close/false) | PASS |
| text-frame guard in pose_ws.py (CR-01) | grep `isinstance.*bytes.*bytearray` | Line 72 | PASS |

---

### Probe Execution

No `scripts/*/tests/probe-*.sh` files found. No probes declared in PLAN frontmatter. Step skipped.

---

### Requirements Coverage

Phase 5 supersedes Phase-4-era requirements REF-02, DOCK-04, DOCK-08 and revises SEC-07. The REQUIREMENTS.md traceability table does not yet have Phase 5 entries (it was last updated 2026-05-19, before Phase 5). Verification is conducted against the five SC criteria directly, per the phase goal statement.

| SC / Decision | Phase Requirement | Status | Evidence |
|---------------|-------------------|--------|----------|
| SC-1 (no server device) | No CAMERA_INDEX, getUserMedia in browser | SATISFIED | config.py clean; VideoCard.tsx line 295 |
| SC-2 (no VideoCapture, WS-only) | D-01/D-02: WS-only live path | SATISFIED | camera.py deleted; no VideoCapture in app/ |
| SC-3 (Docker full stack) | D-08: compose wire-up | PARTIAL (static OK, runtime human-needed) | docker-compose.yml + nginx verified |
| SC-4 (frame ordering, rep correctness) | D-06/D-09: frame-id protocol + cumulative reps | SATISFIED | frame-id echo + CR-02/CR-03 fixes verified |
| SC-5 (responsive feed) | D-10: 24fps / JPEG 0.6 / MAX_IN_FLIGHT=2 | HUMAN-NEEDED | Code implements spec; runtime feel unverifiable statically |
| D-04 (WS auth via is_authenticated) | SEC-07 revision | SATISFIED | pose_ws.py lines 32–34 |
| D-07 (camera-denied inline state) | No toast, no blank screen | SATISFIED (static code path verified; runtime see human check) | VideoCard.tsx lines 463–475 |
| D-11 (padding-aware overlay) | padX/padY undo MoveNet 192-square | SATISFIED | VideoCard.tsx lines 91–95 |
| DOCK-04 supersession | nginx WS upgrade instead of SSE Connection "" | SATISFIED | nginx.conf lines 49–55 |
| DOCK-08 supersession | README no longer mentions host-run workaround | SATISFIED | README.md lines 14–26 |
| REF-02 supersession | CameraWorker device loop removed | SATISFIED | camera_service.py is a stub; no thread or queue |

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `backend/tests/test_camera_blueprint.py` | 1–110 | Stale test file: tests for deleted endpoints (/api/video_feed, /api/stop_camera, /api/send_string, /api/exercise_data_stream) and removed attributes (app.perceiver, app.camera_service) | WARNING | 10 of 11 tests FAIL or ERROR; `pytest` full suite reports 12 failed + 10 errors. Does not affect live code correctness but the backend test suite has a misleadingly high failure count. |
| `backend/tests/test_camera_service.py` | 1–131 | Stale test file: tests for CameraWorker which no longer exists in camera_service.py | WARNING | 10 tests ERROR at setup. Same issue. |
| `backend/tests/test_blueprints_validation.py` | 40–52 | Two tests reference `app.camera_service` which is no longer attached to the app | WARNING | 2 tests FAIL. Same root cause. |
| `backend/app/services/camera_service.py` | 19 | `self._lock = threading.Lock()` — lock is acquired nowhere; WR-06 from code review | INFO | Dead code; not a correctness risk; confusing to future readers |
| `frontend/src/test/setup.ts` | 3–29 | `MockEventSource` polyfill — SSE endpoint deleted, EventSource no longer used | INFO | Dead test infrastructure; IN-03 from code review |
| `backend/Evaluator.py` | 20 | `cv2.VideoCapture(INPUT)` — but header says "DO NOT USE IN PROJECT IMPLEMENTATION" | INFO | Not imported by the live app (confirmed: no `import Evaluator` in backend/app/); it is a legacy example file, not part of the live path |

No `TBD`, `FIXME`, or `XXX` debt markers found in any Phase 5 modified live-path files.

---

### Human Verification Required

#### 1. Full-Stack Docker End-to-End (SC-3 + SC-4 runtime)

**Test:** From repo root run `cp backend/.env.example backend/.env` (fill `SECRET_KEY`), then `docker compose up --build`. Wait for all three services to reach healthy status (backend may take 60–90 s). Open `http://localhost` in Chrome. Log in. Dashboard → pick an exercise (e.g. Pushups) → click Start Camera.

**Expected:**
- Browser native camera-permission prompt appears (SC-1 runtime)
- Live video renders in VideoCard
- Green skeleton overlay tracks and aligns with body (D-11 padding undo correct)
- Rep counter increments; Grade badge updates (SC-4 runtime, SC-3)
- DevTools Network → `/api/pose` shows status **101** (WS upgrade through nginx confirmed)
- Backend logs show NO "Downloading"/"tfhub.dev" and NO "Illegal instruction" (ARM64 native wheel, Pitfall 4)

**Why human:** Requires live webcam + Docker container runtime; cannot be scripted.

#### 2. Permission-Denied Inline State (D-07)

**Test:** In a fresh browser tab (or incognito), block camera permission for `http://localhost`, click Start Camera on Dashboard.

**Expected:** VideoCard transitions to `camera-denied` state showing "Camera access needed" message and a working Retry button. NOT a Sonner toast. NOT a blank screen. Retry button re-invokes `getUserMedia` and shows the permission prompt again.

**Why human:** Requires OS/browser permission blocking — not scriptable in automated testing.

#### 3. Cumulative Rep Preservation Across Reconnect (D-06 runtime)

**Test:** With a workout running (accumulate 5+ reps), run `docker compose stop backend` then `docker compose start backend`. Observe the VideoCard and rep counter during the drop and reconnect window.

**Expected:** VideoCard shows "Connection lost" scrim during the outage; rep counter stays at its pre-drop value (does NOT reset to 0); streaming resumes after reconnect; subsequent reps continue incrementing from the preserved total.

**Why human:** Requires live container manipulation and runtime WS state machine behavior.

#### 4. Perceived Latency (SC-5)

**Test:** Perform a set of pushups with the Docker stack running. Observe the skeleton overlay and rep counter responsiveness.

**Expected:** Feed feels responsive — comparable to prior MJPEG baseline. Skeleton tracks pose in near-real-time. Rep counts register within 1–2 seconds of completing a movement.

**Why human:** Subjective responsiveness; spike 001 validated WS latency baseline but final UX judgment requires human observation.

---

### Gaps Summary

No blockers were found. All three BLOCKER findings from 05-REVIEW.md (CR-01, CR-02, CR-03) are confirmed fixed in the codebase. The phase goal is statically achieved for SC-1, SC-2, and SC-4. SC-3 and SC-5 require runtime human verification as planned (marked as manual in 05-VALIDATION.md from the start of the phase).

**One notable finding (WARNING, not blocker):** The backend test suite has 22 failures/errors (12 FAILED + 10 ERROR) caused by three stale test files (`test_camera_blueprint.py`, `test_camera_service.py`, `test_blueprints_validation.py`) that test the deleted camera blueprint and removed app attributes. These files were not updated when the camera path was deleted in Plan 03. The live code is correct; only the test hygiene is affected. The 35 remaining backend tests pass cleanly.

---

_Verified: 2026-05-27T13:20:00Z_
_Verifier: Claude (gsd-verifier)_
