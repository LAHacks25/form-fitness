"""
Spike 001 — WebSocket frame-shipping latency.

Standalone Flask + flask-sock server that mirrors the Phase 5 data path:
  browser getUserMedia -> JPEG frame over WS -> cv2.imdecode -> MoveNet ->
  keypoints JSON back to the browser.

Self-contained: no dependency on the real app package. Loads the SAME MoveNet
model the app uses (singlepose/lightning/4) so inference cost is realistic.

Run:  conda run -n lahax python server.py
Open: http://localhost:8765
"""
import json
import os
import time

import cv2
import numpy as np
import tensorflow as tf
import tensorflow_hub as hub
from flask import Flask, send_from_directory
from flask_sock import Sock

MODEL_URL = "https://tfhub.dev/google/movenet/singlepose/lightning/4"
MOVENET_INPUT = 192  # lightning expects 192x192 int32 RGB
HERE = os.path.dirname(os.path.abspath(__file__))

print("Loading MoveNet (singlepose/lightning/4) — uses TF-Hub cache...")
_t0 = time.perf_counter()
_model = hub.load(MODEL_URL)
_movenet = _model.signatures["serving_default"]
print(f"Model ready in {time.perf_counter() - _t0:.1f}s")

app = Flask(__name__)
# Larger WS frames: a 640x480 JPEG can exceed the default 16KB max_message_size.
sock = Sock(app)
app.config["SOCK_SERVER_OPTIONS"] = {"max_message_size": 8 * 1024 * 1024}


def run_movenet(rgb: np.ndarray):
    """rgb: HxWx3 uint8. Returns (keypoints[17][y,x,conf], infer_ms)."""
    img = tf.image.resize_with_pad(tf.expand_dims(rgb, axis=0), MOVENET_INPUT, MOVENET_INPUT)
    img = tf.cast(img, dtype=tf.int32)
    t = time.perf_counter()
    outputs = _movenet(img)
    kp = outputs["output_0"].numpy()  # [1, 1, 17, 3] -> (y, x, confidence), normalized
    infer_ms = (time.perf_counter() - t) * 1000.0
    return kp[0, 0].tolist(), infer_ms


@app.route("/")
def index():
    return send_from_directory(HERE, "index.html")


@sock.route("/ws")
def ws(ws):
    """Receive binary JPEG frames; reply with keypoints + server-side timing."""
    while True:
        msg = ws.receive()
        if msg is None:
            break
        t_recv = time.perf_counter()

        # The client prepends an 8-byte little-endian frame id so it can match
        # the reply to the send timestamp it kept locally (round-trip timing).
        frame_id = int.from_bytes(msg[:8], "little")
        jpeg = np.frombuffer(msg[8:], dtype=np.uint8)

        t_dec = time.perf_counter()
        bgr = cv2.imdecode(jpeg, cv2.IMREAD_COLOR)
        if bgr is None:
            ws.send(json.dumps({"frame_id": frame_id, "error": "decode_failed"}))
            continue
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        decode_ms = (time.perf_counter() - t_dec) * 1000.0

        keypoints, infer_ms = run_movenet(rgb)

        server_ms = (time.perf_counter() - t_recv) * 1000.0
        ws.send(json.dumps({
            "frame_id": frame_id,
            "keypoints": keypoints,          # 17 x [y, x, confidence], normalized 0..1
            "bytes": len(msg) - 8,
            "decode_ms": round(decode_ms, 2),
            "infer_ms": round(infer_ms, 2),
            "server_ms": round(server_ms, 2),  # full server-side handling time
        }))


if __name__ == "__main__":
    # threaded=True: one thread per WS connection (matches the app's gthread model).
    print("Open http://localhost:8765")
    app.run(host="127.0.0.1", port=8765, threaded=True)
