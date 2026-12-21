# Phase 5: Browser-based camera capture - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-27
**Phase:** 05-browser-based-camera-capture
**Areas discussed:** Migration strategy, WS auth & rep-state, Connection resilience, Backend containerization

---

## Migration strategy

| Option | Description | Selected |
|--------|-------------|----------|
| Replace entirely | Remove cv2.VideoCapture, MJPEG/SSE endpoints, CAMERA_INDEX; WS is the only camera path | ✓ |
| Coexist behind a flag | Keep both paths; env flag selects which | |
| Keep MJPEG as fallback | WS primary, auto-fallback to MJPEG on failure | |

**User's choice:** Replace entirely
**Notes:** Cleanest; no dual maintenance; spike already validated the replacement. Drives removal of `/api/video_feed`, `/api/exercise_data_stream`, `/api/send_string`, `/api/stop_camera`.

---

## WS auth & rep-state

| Option | Description | Selected |
|--------|-------------|----------|
| Reuse session cookie at handshake | Flask-Login cookie sent on WS upgrade; reject if unauthenticated | ✓ |
| Short-lived WS token | Mint token via authed HTTP endpoint, pass in WS | |

**User's choice:** Reuse session cookie at handshake
**Notes:** Same-origin behind nginx; no new auth mechanism. Rep-state held in a per-connection exercise instance keyed by current_user.id.

---

## Connection resilience

| Option | Description | Selected |
|--------|-------------|----------|
| Auto-reconnect, preserve reps | Client retries with backoff; client holds running total | ✓ |
| Auto-reconnect, reset reps | Reconnects but count restarts from zero | |
| Stop and show reconnect button | Halt; explicit manual resume | |

**User's choice (disconnect):** Auto-reconnect, preserve reps — client is source of truth for the cumulative count.

| Option | Description | Selected |
|--------|-------------|----------|
| Inline message + retry guidance | VideoCard shows "camera access needed" + Retry | ✓ |
| Toast notification only | Transient toast; card stays idle | |

**User's choice (camera denied):** Inline message + retry guidance.

---

## Backend containerization

| Option | Description | Selected |
|--------|-------------|----------|
| Wire backend into compose + verify local | Enable backend service; confirm full stack runs on macOS via docker compose up | ✓ |
| Just remove device dependency | Container-capable but no compose wiring | |
| Go all the way to cloud deploy | Containerize + deploy online (HTTPS, hosting, secrets) | |

**User's choice:** Wire backend into compose + verify local
**Notes:** Satisfies ROADMAP success criterion #3. Cloud deploy deferred to its own phase.

---

## Claude's Discretion

- Exact WS message/envelope protocol and how exercise name + capture params are sent on connect.
- In-app camera-device picker vs native browser selection (default: native).
- WS library wiring (spike used flask-sock, compatible with gthread).
- Reconnect backoff curve and in-flight/drop-oldest implementation.

## Deferred Ideas

- Cloud deployment (hosting, HTTPS/TLS for off-localhost getUserMedia, secrets) — own phase.
- WebRTC transport — not needed; WS validated as responsive.
- In-app camera-device picker — only if native selection proves insufficient.
