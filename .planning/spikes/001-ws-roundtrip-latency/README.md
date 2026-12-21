---
spike: 001
name: ws-roundtrip-latency
type: standard
validates: "Given webcam frames from getUserMedia, when shipped as JPEG over a WebSocket to Flask + MoveNet and keypoints are returned and drawn, then the live feed feels responsive at a usable frame rate"
verdict: VALIDATED
related: []
tags: [camera, websocket, latency, movenet, phase-5, browser-capture]
---

# Spike 001: WebSocket round-trip latency

## What This Validates

**Given** webcam frames from `getUserMedia`, **when** shipped as JPEG over a
WebSocket to a Flask backend that runs MoveNet and returns keypoints, **then**
the live feed (skeleton drawn from *server-returned* data) feels responsive at a
usable frame rate.

This de-risks **Phase 5** (browser-based camera capture) before committing to the
rewrite. The kill question: is the round-trip fast enough, and where does the
time actually go — inference, transport, or encoding?

## Research

| Approach | Tool | Pros | Cons | Status |
|----------|------|------|------|--------|
| WebSocket, binary JPEG | flask-sock (simple-websocket) | Ordered delivery (rep counting safe), low overhead, drop-in with Flask gthread | Manual backpressure | **Chosen** |
| HTTP POST per frame | Flask route | Trivial | No ordering guarantee under concurrency → reordered frames break stateful rep counting | Rejected |
| WebRTC (getUserMedia → PeerConnection) | aiortc | Lowest latency, native video transport | Heavy: SDP/ICE/codec negotiation; overkill to de-risk | Deferred |

**Chosen approach:** WebSocket shipping binary JPEG frames. Frames carry an 8-byte
little-endian frame id so the client can match each reply to its send timestamp
(true round-trip timing). Server reports its own decode + inference time, so the
client can subtract it to isolate transport.

**Gotchas found while building:**
- `flask-sock` default `max_message_size` is small; a 640px JPEG can exceed it →
  set to 8 MB.
- MoveNet uses `resize_with_pad` to 192×192, so returned keypoints are normalized
  to the *padded square*, not the source frame. The overlay must undo the padding
  or the skeleton drifts (handled in `drawSkeleton`).
- Backpressure matters: without an in-flight cap the client queues frames and
  latency reads artificially high. Capped at 2 in-flight, drop-oldest.

## How to Run

```bash
conda run -n lahax python .planning/spikes/001-ws-roundtrip-latency/server.py
# then open http://localhost:8765 and click Start (grant camera access)
```

## What to Expect

- Your webcam (mirrored, selfie-style) with a green MoveNet skeleton drawn from
  keypoints the **server** computed and sent back.
- A live HUD: round-trip ms, received fps, a per-stage breakdown (encode →
  transport → server decode → inference → render), and bandwidth.
- Sliders for capture resolution, JPEG quality, and target send rate — sweep them
  and watch the trade-offs move in real time.
- A colored verdict chip: **Responsive** (<120ms & ≥15fps) / **Usable** / **Laggy**.
- **Export JSON log** downloads every frame's timing + a summary (p50/p95).

## Observability

Forensic log layer: every received frame is recorded with full timing
(`rt`, `encMs`, `transport_ms`, `decode_ms`, `infer_ms`, `render_ms`, `bytes`) and
the active config. **Export JSON log** dumps the array plus a computed summary
(avg / p50 / p95 round-trip, per-stage averages, dropped-frame count).

## Investigation Trail

- **Built:** standalone Flask + flask-sock server loading the same MoveNet
  singlepose/lightning/4 the app uses; browser page captures via canvas
  `toBlob('image/jpeg')` and ships binary over WS.
- Verified server boots, loads MoveNet, and serves the page (HTTP 200, listening
  on :8765). Awaiting human run to capture real round-trip numbers on this Mac.

## Results

**VALIDATED** (human run, 2026-05-27). The browser→WS→MoveNet→browser round-trip
feels responsive — the live skeleton (drawn from server-returned keypoints) tracks
smoothly. Confirmed working at the **max** capture width and **30 fps** target send
rate with no perceptible lag, which is a strong margin: the real deployment defaults
sit well inside what the path handles.

**The decisive finding:** MoveNet (lightning) resizes every input to **192×192**
before inference, so capture width above ~384 px is downsampled away — extra
bandwidth and encode cost for zero accuracy gain. "Works fine at max width" locally
masks a per-user cost that matters once deployed.

### Recommended Phase 5 capture defaults (LOCKED)

| Setting | Value | Rationale |
|---|---|---|
| Capture width | **384 px** | Clean headroom over MoveNet's 192; far less bandwidth than max with no accuracy loss |
| JPEG quality | **0.6** | Keypoints robust to moderate compression; small frames |
| Send rate (deployed) | **24 fps** | Smooth feel, ~20% less server inference load than 30 |
| Backpressure | **2 in-flight, drop-oldest** | Keeps latency honest under hiccups; validated here |

Local dev may run 30 fps / higher width freely; 24 fps @ 384 px is the deployed
default because it scales per-user without sacrificing anything MoveNet can use.

### Feasibility signal for Phase 5
GREEN. WebSocket binary JPEG transport is fast enough and preserves ordering (safe
for stateful rep counting). The path is proven; Phase 5 is a plumbing rewrite of the
acquisition/transport layer, not a research risk.
