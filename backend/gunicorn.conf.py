# backend/gunicorn.conf.py
# gthread is the correct worker class for flask-sock.
# simple-websocket detects 'gunicorn.socket' in WSGI environ (all worker classes
# including gthread inject it). Each active WS client holds one thread for the
# duration of the connection.
# workers=1: single user local dev; increase to 2+ for production multi-user.
#   (workers=1 constraint previously existed for the single webcam device-lock —
#    that constraint is REMOVED in Phase 5; browser captures the webcam now.)
# threads=8: 1 WS per concurrent user + HTTP threads; 8 is sufficient for local dev.
# timeout=0: WS connections are long-lived — watchdog must be disabled.
# preload_app=True: TF model loaded once in master; CoW fork into workers.
# max_requests=0: NEVER recycle — recycling kills in-flight WS connections.
# worker_tmp_dir=/dev/shm: heartbeat files use shared memory (faster in Docker)

bind = "0.0.0.0:8000"
worker_class = "gthread"
workers = 1
threads = 8          # was 4; each active WS client uses one thread
timeout = 0
keepalive = 5
preload_app = True
worker_tmp_dir = "/dev/shm"
max_requests = 0        # never recycle — would kill in-flight WS connections
accesslog = "-"         # stdout
errorlog = "-"          # stderr
loglevel = "info"
