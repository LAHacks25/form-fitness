# Spike Manifest

## Idea

De-risk Phase 5 (browser-based camera capture) for Form Fitness: move live camera
acquisition out of server-side OpenCV (`cv2.VideoCapture`) and into the browser via
`getUserMedia()`, shipping frames to the backend over WebSocket for MoveNet pose
processing. This enables online/cloud deployment and full Docker containerization
(the server never touches a webcam) and gives native browser camera-permission UX +
device selection. The open question: is the round-trip fast enough to feel as good
as today's server-side MJPEG feed? Context: `.planning/notes/camera-docker-host-split.md`.

## Requirements

_(emerge from spike findings + user choices during spiking)_

- Transport must preserve frame ordering (rep counting is stateful) → WebSocket, not per-frame HTTP POST.
- Capture width **384 px** — above this is wasted: MoveNet lightning downsamples every input to 192×192.
- JPEG quality **0.6** — robust keypoint detection at low bandwidth.
- Deployed send rate **24 fps** (local dev may go higher); backpressure = 2 frames in-flight, drop-oldest.
- Frames carry an 8-byte frame id; server returns keypoints + its own decode/inference timing.

## Spikes

| # | Name | Type | Validates | Verdict | Tags |
|---|------|------|-----------|---------|------|
| 001 | ws-roundtrip-latency | standard | getUserMedia → JPEG/WS → MoveNet → keypoints back feels responsive at usable fps | ✓ VALIDATED | camera, websocket, latency, movenet, phase-5 |
