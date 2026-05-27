# Phase 5: Browser-based camera capture - Context

**Gathered:** 2026-05-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Move live camera acquisition out of the server-side OpenCV path and into the
browser. The browser captures the webcam via `getUserMedia()`, ships JPEG frames
over a WebSocket to the Flask backend, which runs MoveNet pose estimation and
returns keypoints + exercise metrics; the browser draws the skeleton overlay and
counts reps. The backend no longer opens any camera device, which makes it fully
containerizable and deployable online.

**In scope:** browser capture + WS transport (both ends), server-side MoveNet over
WS, client-side skeleton overlay + rep counting, removal of the old OpenCV/MJPEG/SSE
path, and wiring the backend into `docker compose` with local verification on macOS.

**Out of scope:** actual cloud deployment (hosting, HTTPS/TLS, secrets), WebRTC
transport, and any new exercises or grading logic (MoveNet + exercise grading are
reused unchanged).

</domain>

<decisions>
## Implementation Decisions

### Migration strategy
- **D-01:** **Replace the server-side OpenCV path entirely.** The WebSocket path
  becomes the *only* camera path. There is no coexistence flag and no MJPEG fallback.
- **D-02:** Remove `cv2.VideoCapture` usage, the MJPEG endpoint `/api/video_feed`,
  the SSE endpoint `/api/exercise_data_stream`, the session-control endpoints
  `/api/send_string` and `/api/stop_camera`, and the `CAMERA_INDEX` config/env
  (added in Phase 4 follow-up) — all superseded by the WS path.
- **D-03:** The `CameraWorker` device-polling loop is removed. `CameraService`
  becomes a per-connection registry of exercise state rather than a webcam-thread owner.

### WebSocket auth & rep-state
- **D-04:** The WebSocket authenticates by **reusing the existing Flask-Login session
  cookie** sent on the WS upgrade handshake (same-origin). The WS handler checks
  `current_user.is_authenticated` and closes the connection if not authenticated.
  No new token mechanism.
- **D-05:** Rep-counting state lives in a **per-WebSocket-connection exercise instance**
  (`exercise_map[name](perceiver)`), associated with `current_user.id`. The exercise
  name is selected by the client at connection start (protocol detail = Claude's discretion).

### Connection resilience
- **D-06:** On a mid-workout WS drop, the **client auto-reconnects with backoff**.
  The **client is the source of truth for the running rep total** — it preserves the
  count across reconnects. Server-side rep-state resets on each new connection (the
  per-connection instance is fresh), so the server reports deltas/state and the client
  owns the cumulative total.
- **D-07:** When browser camera permission is denied/blocked, the VideoCard shows an
  **inline "camera access needed" state with retry guidance + a Retry button** — no
  crash, no dead screen, no reliance on a transient toast.

### Containerization
- **D-08:** Wire the **backend service into `docker compose`** (enable it in
  `docker-compose.yml`) and **verify the full stack runs locally on macOS** via
  `docker compose up`, with pose detection working through the browser. This satisfies
  ROADMAP success criterion #3. Stop at proven-local — no cloud deploy in this phase.

### Locked by Spike 001 (do not re-decide)
- **D-09:** Transport = **WebSocket, binary JPEG**, with an 8-byte little-endian
  frame-id header per frame; ordered delivery (required for stateful rep counting).
- **D-10:** Capture defaults = **384 px width · JPEG quality 0.6 · 24 fps (deployed)**;
  backpressure = **2 frames in-flight, drop-oldest**. Local dev may exceed these.
- **D-11:** Skeleton is drawn **client-side** from server-returned keypoints over a
  local `<video>` element (instant display, no round-trip for the video itself).
  MoveNet keypoints are normalized to a padded 192×192 square — the overlay must
  undo the padding (proven in the spike).

### Claude's Discretion
- Exact WS message/envelope protocol (frame format, how the exercise name + capture
  params are sent on connect, JSON shape of the keypoints/metrics reply).
- Whether to add an in-app camera-device picker (`enumerateDevices`) or rely on the
  browser's native camera selection. Default: rely on native unless trivial to add.
- WS library wiring within the existing Flask app (spike used `flask-sock`; it is
  compatible with the app's gunicorn `gthread` model).
- Reconnect backoff curve and the in-flight/drop-oldest implementation details.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Spike findings (validated — locked decisions D-09..D-11)
- `.planning/spikes/MANIFEST.md` — locked capture defaults + transport requirements.
- `.planning/spikes/001-ws-roundtrip-latency/README.md` — verdict, latency findings, the MoveNet-192 padding gotcha, and the chosen WebSocket approach.
- `.planning/spikes/001-ws-roundtrip-latency/server.py` — reference flask-sock WS server (frame-id protocol, JPEG decode, MoveNet inference, timing reply).
- `.planning/spikes/001-ws-roundtrip-latency/index.html` — reference browser capture loop, backpressure, and padding-aware skeleton overlay.

### Architecture context
- `.planning/notes/camera-docker-host-split.md` — why the backend ran on the host, the macOS device limitation this phase removes, and the current data-flow diagram.
- `.planning/ROADMAP.md` §Phase 5 — goal + 5 success criteria.

### Code to modify/replace (current server-side path)
- `backend/app/services/camera_service.py` — `CameraService` / `CameraWorker` (device loop removed; becomes per-connection state).
- `backend/app/blueprints/camera.py` — MJPEG/SSE/session endpoints to be replaced by the WS route.
- `backend/app/__init__.py` — service wiring + `CAMERA_INDEX` usage to remove; WS registration to add.
- `backend/config.py` — remove `CAMERA_INDEX`.
- `backend/gunicorn.conf.py` — `workers=1` constraint can relax (no single camera device).
- `frontend/src/components/dashboard/VideoCard.tsx` — `<img>` MJPEG viewer → `getUserMedia` + canvas + WS + overlay.
- `frontend/src/hooks/useExerciseStream.ts` — SSE `EventSource` → WS message consumer.
- `docker-compose.yml` — enable the backend service for full-stack local run.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- MoveNet inference + exercise grading (`pose_estimation/`, `exercise.process`) — reused unchanged; only the *acquisition* layer changes.
- VideoCard state machine (idle/connecting/streaming/error) — adaptable to the new getUserMedia + WS lifecycle.
- Flask-Login session + `@login_required` pattern — reused for WS handshake auth.

### Established Patterns
- Per-session keying by `current_user.id` (already used by the OpenCV `CameraService`) carries directly to per-WS-connection state.
- nginx reverse-proxy serves frontend + proxies `/api/` same-origin (Phase 3) — WS upgrade must be proxied too (`Upgrade`/`Connection` headers).

### Integration Points
- New WS route on the Flask app (replaces camera blueprint endpoints).
- Frontend WS client replaces the MJPEG `<img>` src and the SSE EventSource.
- `docker-compose.yml` backend service + nginx WS-proxy config.

</code_context>

<specifics>
## Specific Ideas

- The spike's `server.py` and `index.html` are working reference implementations —
  the plan should treat them as the starting shape for the real WS endpoint and the
  VideoCard rewrite, hardened for auth, reconnection, and the existing UI.

</specifics>

<deferred>
## Deferred Ideas

- **Cloud deployment** (hosting, HTTPS/TLS — required because `getUserMedia` needs a
  secure context off-localhost, secrets management) — its own future phase.
- **WebRTC transport** — lower-latency alternative; not needed (WS validated as
  responsive in Spike 001).
- **In-app camera-device picker** — only if native browser selection proves insufficient.

None of these block Phase 5.

</deferred>

---

*Phase: 05-browser-based-camera-capture*
*Context gathered: 2026-05-27*
