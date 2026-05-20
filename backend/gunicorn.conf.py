# backend/gunicorn.conf.py
# Source: ARCHITECTURE.md + SUMMARY.md (settled decisions)
# gthread is the ONLY correct worker class for this app.
# Rationale:
#   - cv2.VideoCapture.read() is a blocking C extension: gevent/eventlet stall
#   - workers=1: one webcam device, one in-memory CameraService registry
#   - threads=4: MJPEG thread + SSE thread + 2 API threads, all in one process
#   - timeout=0: MJPEG/SSE streams never "complete" — watchdog must be disabled
#   - preload_app=True: TF model loaded once in master, shared via CoW fork
#   - worker_tmp_dir=/dev/shm: heartbeat files use shared memory (faster in Docker)

bind = "0.0.0.0:8000"
worker_class = "gthread"
workers = 1
threads = 4
timeout = 0
keepalive = 5
preload_app = True
worker_tmp_dir = "/dev/shm"
max_requests = 0        # never recycle — would kill camera background threads
accesslog = "-"         # stdout
errorlog = "-"          # stderr
loglevel = "info"
