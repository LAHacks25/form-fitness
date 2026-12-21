---
phase: 05-browser-based-camera-capture-pivot-acquisition-from-server-s
reviewed: 2026-05-27T00:00:00Z
depth: standard
files_reviewed: 13
files_reviewed_list:
  - backend/app/__init__.py
  - backend/app/blueprints/pose_ws.py
  - backend/app/extensions.py
  - backend/app/services/camera_service.py
  - backend/config.py
  - backend/gunicorn.conf.py
  - frontend/nginx/nginx.conf
  - docker-compose.yml
  - frontend/src/components/dashboard/ExerciseTabs.tsx
  - frontend/src/components/dashboard/VideoCard.tsx
  - frontend/src/hooks/useWorkoutSession.ts
  - frontend/src/pages/dashboard.tsx
  - frontend/src/test/setup.ts
findings:
  critical: 3
  warning: 6
  info: 4
  total: 13
status: issues_found
---

# Phase 5: Code Review Report

**Reviewed:** 2026-05-27
**Depth:** standard
**Files Reviewed:** 13
**Status:** issues_found

## Summary

This phase pivots camera acquisition from server-side OpenCV to browser `getUserMedia` + a flask-sock WebSocket (`/api/pose`) running MoveNet per-connection. The architecture is sound: the WS auth gate is correct (manual `current_user.is_authenticated`, no `@login_required`), per-connection `Perciever` isolation is correctly implemented (no shared mutable state), the nginx WS-upgrade config is correct, and the 8 MB DoS cap functions (verified `SOCK_SERVER_OPTIONS` is read lazily at connect time, so its placement after `init_app` is harmless). `cv2.imdecode` in the decode path is the expected JPEG-decode usage, not a finding.

However, the binary frame protocol has an **unhandled text-frame crash path** (BLOCKER), and the **cumulative-rep-across-reconnect logic is broken in two independent places** (BLOCKER + WARNING) — the headline correctness requirement for this phase regresses on reconnect. There is also a **backpressure counter leak** that permanently stalls the capture loop after a frame is dropped mid-flight. Details below.

## Narrative Findings (AI reviewer)

## Critical Issues

### CR-01: WS receive loop crashes on any non-binary (text) frame

**File:** `backend/app/blueprints/pose_ws.py:64-72`
**Issue:** Inside the receive loop, `ws.receive()` returns a `str` for text frames and `bytes` for binary frames. The code unconditionally does `frame_id = int.from_bytes(msg[:8], 'little')`. If a client (or an attacker holding a valid session) sends a text frame after the init message — e.g. `ws.send("hello")` — `msg[:8]` is a `str`, and `int.from_bytes()` raises `TypeError: cannot convert 'str' object to bytes`. The exception is unhandled, tearing down the handler. There is no `try/except` around frame parsing. This is an authenticated-client DoS / robustness defect: a single malformed text frame kills the session. The init parse at line 43 is guarded, but the hot loop is not.
**Fix:**
```python
while True:
    msg = ws.receive()
    if msg is None:
        break
    if not isinstance(msg, (bytes, bytearray)) or len(msg) < 8:
        ws.send(json.dumps({'error': 'bad_frame'}))
        continue
    t0 = time.perf_counter()
    frame_id = int.from_bytes(msg[:8], 'little')
    jpeg = np.frombuffer(msg[8:], dtype=np.uint8)
    ...
```

### CR-02: Cumulative reps regress to zero (and stall) on reconnect — double accumulator with broken connection-boundary detection

**File:** `frontend/src/hooks/useWorkoutSession.ts:82-91`; `frontend/src/pages/dashboard.tsx:43-60`
**Issue:** The phase's central correctness requirement (D-06: cumulative reps must never reset on reconnect) is broken. `useWorkoutSession.ingestMetrics` resets its per-connection baseline (`prevConnectionRepsRef = 0`) only when it detects a connection boundary: `!wasConnectedRef.current && update.connected`. But `dashboard.tsx:handleMetrics` hard-codes `connected: true` on **every** metrics frame and never feeds a `connected: false` update when the WS drops. Therefore `wasConnectedRef` is set `true` on the first frame and never returns to `false`. On reconnect the server's rep counter restarts at 0, so `update.reps` drops from (say) 12 to 1. With `prevConnectionRepsRef` still at 12, `delta = max(0, 1 - 12) = 0`, and it stays 0 until the new connection's rep count climbs back past 12. Result: every rep performed after a reconnect is silently dropped until the user re-earns the pre-drop total — a direct violation of D-06. The connection boundary is never observed because the only producer of `connected` is a constant `true`.
**Fix:** Make VideoCard report disconnect/reconnect transitions, and feed them through. Minimal version — have `dashboard.tsx` flip a connected flag from VideoCard's `reconnecting`/`streaming` transitions and pass it into `ingestMetrics` instead of a constant:
```ts
// VideoCard: add onConnectionChange?(connected: boolean) prop, call it
//   onopen  -> onConnectionChange(true)
//   onclose -> onConnectionChange(false)   // before scheduling reconnect
// dashboard.handleMetrics: connected: wsConnected (real state), not literal true
```
Then `useWorkoutSession`'s boundary detection will fire and reset `prevConnectionRepsRef` correctly.

### CR-03: Backpressure counter leaks on dropped/aborted frames, permanently stalling capture

**File:** `frontend/src/components/dashboard/VideoCard.tsx:153-181, 215`
**Issue:** `inFlightRef` is incremented inside the `toBlob` -> `arrayBuffer().then()` callback immediately before `ws.send(out)` (line 172), and decremented only in `ws.onmessage` (line 215) when a reply arrives. The counter has no path to recover when an in-flight frame never gets a reply. This happens whenever the socket closes between `ws.send()` and the server reply (mid-workout drop — the exact scenario this phase must handle): up to `MAX_IN_FLIGHT` (2) increments are stranded. On reconnect, `inFlightRef` is **not** reset (only `handleStart` resets it, line 269; the `connectWS` reconnect path at line 183 does not). With `inFlightRef.current >= MAX_IN_FLIGHT` permanently true, `captureAndSend` early-returns forever (line 155) and the reconnected session sends zero frames — the video appears live but no metrics ever arrive. A drop-oldest backpressure scheme that can deadlock defeats its own purpose.
**Fix:** Reset `inFlightRef.current = 0` at the start of each connection (in `ws.onopen`, alongside the existing resets at lines 199-201), and additionally decrement on error replies / never-arriving frames. At minimum:
```ts
ws.onopen = () => {
  ws.send(JSON.stringify({ exercise: exName }));
  reconnectAttemptRef.current = 0;
  lastConnectionRepsRef.current = 0;
  inFlightRef.current = 0;   // FIX: clear stranded in-flight count on (re)connect
  setVideoState("streaming");
};
```

## Warnings

### WR-01: VideoCard maintains a second, dead cumulative-rep accumulator that duplicates and contradicts the hook

**File:** `frontend/src/components/dashboard/VideoCard.tsx:133-135, 218-222`
**Issue:** VideoCard keeps `lastConnectionRepsRef` and `cumulativeRepsRef` and computes a cumulative total in `onmessage` (lines 219-222), but it never surfaces `cumulativeRepsRef` anywhere — `onMetrics` forwards raw `serverReps` (line 236), and the dashboard reads `session.cumulativeReps` from the hook instead. So there are two independent cumulative accumulators (one in VideoCard, one in `useWorkoutSession`), only one of which is consumed. The VideoCard one is dead computation, and its existence implies the rep logic lives in two places — making CR-02 harder to reason about and inviting future divergence. Pick one owner (the hook, per the documented "single owner" division of responsibility) and delete the VideoCard accumulator.
**Fix:** Remove `cumulativeRepsRef` and its `+= delta` math from VideoCard; keep only what `onMetrics` actually needs (raw `serverReps`, `goodReps`, `grade`, `keypoints`). Centralize cumulative logic in `useWorkoutSession`.

### WR-02: keypoints validated for length but not for per-row shape before indexing

**File:** `frontend/src/components/dashboard/VideoCard.tsx:82-112, 230`
**Issue:** `drawSkeleton` indexes `kp[i][1]`, `kp[i][0]`, `kp[i][2]` for `i` up to 16 (line 107) and for edge endpoints up to 16 (EDGES). The only guard before the call is `keypoints.length > 0` (line 230). The server is expected to send a 17x3 array, but the client treats server output as trusted shape. If the server ever emits a shorter array or rows without 3 elements (e.g. a future change, or a partial/garbled `JSON.parse` that still yields an array), `kp[i]` is `undefined` and `kp[i][1]` throws `TypeError`, which is swallowed by the `onmessage` try/catch but skips the metrics callback and decrements `inFlight` only because the catch is above... actually the decrement at line 215 runs before drawSkeleton, so `inFlight` is fine, but the rep/grade update is silently lost for that frame. Validate shape.
**Fix:**
```ts
if (overlayRef.current && Array.isArray(keypoints) && keypoints.length >= 17) {
  drawSkeleton(keypoints, overlayRef.current);
}
```
Guard `kp[i]` length inside `drawSkeleton` too (`if (!kp[i] || kp[i].length < 3) continue;`).

### WR-03: Reconnect uses stale exercise name; switching exercises mid-session is not honored

**File:** `frontend/src/components/dashboard/VideoCard.tsx:245-257, 183-184`
**Issue:** `connectWS(exName)` closes over the `exName` captured when the connection was first opened, and `ws.onclose` re-invokes `connectWS(exName)` with that same captured value. If the user selects a different exercise (dashboard updates `exerciseName` / `selectedExercise`) while a reconnect is pending, the reconnected WS still sends the old exercise in its connect message. The capture loop keeps running on the old exercise. This is a correctness gap for the "switch exercise" flow. Also, `connectWS`'s `useCallback` deps `[captureAndSend, onMetrics]` (line 264) omit `exerciseName`, so even fresh calls can use a stale closure depending on render timing.
**Fix:** Read the current exercise from a ref updated on each render (`exerciseRef.current = exerciseName`) and use `exerciseRef.current` in both `onopen` and the reconnect call, rather than a captured argument.

### WR-04: `connectWS` useCallback dependency array is incomplete / misleading

**File:** `frontend/src/components/dashboard/VideoCard.tsx:264`
**Issue:** `connectWS` lists `[captureAndSend, onMetrics]` as deps but does not actually call `captureAndSend` (it's used in `handleStart`), and it does reference `exerciseName` indirectly via the `exName` arg but not the prop. `handleStart` (line 330) depends on `[connectWS, captureAndSend, exerciseName]`. The mismatch means `connectWS` identity does not change when `exerciseName` changes, reinforcing WR-03. This is a React-hooks-exhaustive-deps violation that masks the stale-closure bug.
**Fix:** Remove the unused `captureAndSend` dep from `connectWS`, and resolve the exercise via a ref (see WR-03) so the callback genuinely has no changing deps.

### WR-05: `handleRetry` calls `handleStart` immediately after `stopStream` — async teardown race

**File:** `frontend/src/components/dashboard/VideoCard.tsx:338-341`
**Issue:** `handleRetry` calls `stopStream()` (which nulls `wsRef`, stops tracks, clears the interval) and then synchronously calls `handleStart()`. `handleStart` is async and immediately sets refs and calls `getUserMedia`. Because `stopStream` set `wsRef.current.onclose = null` before closing, the old socket won't trigger reconnect — good — but the old socket's `close()` is asynchronous and its pending `onmessage`/`toBlob` callbacks may still fire against the now-reused `inFlightRef`/`nextFrameIdRef` that `handleStart` just reset, corrupting the new session's backpressure count. Combined with CR-03 this can wedge a retried session.
**Fix:** Capture the specific `ws` instance in closures (already done for `onclose`) and guard all `inFlightRef` mutations with a per-connection identity check (e.g. `if (wsRef.current !== ws) return;`) in `onmessage`, mirroring the existing guard at line 247.

### WR-06: `CameraService` stub is dead code with an unused lock

**File:** `backend/app/services/camera_service.py:14-20`
**Issue:** The class is explicitly documented as a retained namespace stub with no behavior. `self._lock = threading.Lock()` is created but never acquired anywhere, and nothing instantiates or imports this class in the reviewed Phase 5 wiring (`__init__.py` does not reference it). Dead code with a meaningless lock invites future misuse (someone may assume the lock guards real state). Either remove the file or remove the lock until a real consumer exists.
**Fix:** Delete `camera_service.py` (and any import), or strip `__init__` to a bare `pass` with a TODO, removing the misleading lock.

## Info

### IN-01: `print()` used for MongoDB connection status instead of the configured logger

**File:** `backend/app/__init__.py:61-63`
**Issue:** Connection success/failure goes to `print()` rather than `app.logger`. On a ping failure the exception is printed and swallowed; the app continues booting with a dead Mongo client and no structured log. gunicorn captures stdout, but this bypasses log levels/formatting.
**Fix:** Use `app.logger.info(...)` / `app.logger.error(...)`; consider failing fast on ping failure in production.

### IN-02: `frame_id` parsed from `msg[:8]` without length check produces silent garbage on short frames

**File:** `backend/app/blueprints/pose_ws.py:71-72`
**Issue:** Independent of CR-01, a binary frame shorter than 8 bytes yields a truncated `int.from_bytes` (no error) and an empty `jpeg` buffer, which `cv2.imdecode` returns `None` for — handled at line 78. Behavior is safe but the frame_id echoed back is meaningless. The length guard recommended in CR-01 also resolves this cleanly.
**Fix:** Covered by the `len(msg) < 8` guard in CR-01.

### IN-03: Stale SSE/EventSource references in nginx comments and test setup

**File:** `frontend/nginx/nginx.conf:49-51`; `frontend/src/test/setup.ts:3-29`
**Issue:** The nginx config carries "CHANGED from SSE-era" commentary and `test/setup.ts` still polyfills `EventSource` (MockEventSource, lines 4-29) although the SSE endpoint was deleted in Plan 03 and Phase 5 is WebSocket-only. The EventSource polyfill is harmless but dead, and the comments may mislead. Low priority cleanup.
**Fix:** Remove the `MockEventSource` polyfill if no remaining test depends on it; trim obsolete SSE comments.

### IN-04: Magic numbers in skeleton overlay and capture loop lack named constants

**File:** `frontend/src/components/dashboard/VideoCard.tsx:100, 107-108, 318`
**Issue:** Confidence threshold `0.3` is repeated three times in `drawSkeleton`, the keypoint count `17` is hard-coded in the loop, and the capture cadence `1000 / 24` is inline. These are documented in the header comment but not centralized, so a future fps/threshold change must touch multiple literals.
**Fix:** Extract `const KP_CONF_THRESHOLD = 0.3;`, `const KP_COUNT = 17;`, `const CAPTURE_FPS = 24;` near the existing `MAX_IN_FLIGHT`/`JPEG_QUALITY` constants.

---

_Reviewed: 2026-05-27_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
