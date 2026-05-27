"""
CameraService + CameraWorker — replaces the module-level `global cam` / `global exercise`
state from the hackathon era. Each session owns its own daemon thread that drives
OpenCV; HTTP route generators only read from bounded queues.

No Flask imports allowed in this module (REF-04 service-layer constraint).
"""
import queue
import threading
import time

import cv2

from pose_estimation.utils.drawer import draw as draw_pose


FRAME_GET_TIMEOUT = 0.1
STOP_JOIN_TIMEOUT = 3.0


class CameraWorker:
    """One CameraWorker == one webcam capture loop driven by a single exercise."""

    def __init__(self, session_id, exercise_name, perceiver, exercise_cls, src=0):
        self.session_id = session_id
        self.exercise_name = exercise_name
        self._perceiver = perceiver
        self._exercise_cls = exercise_cls
        self._src = src
        self.frame_queue = queue.Queue(maxsize=2)
        self.data_queue = queue.Queue(maxsize=10)
        self._stop_event = threading.Event()
        self._thread = None
        self._cap = None

    def start(self):
        if self._thread is not None and self._thread.is_alive():
            return
        # Open the camera in the CALLER's thread (typically the Flask request
        # thread). macOS OpenCV builds linked against GStreamer (the conda
        # py-opencv 4.10) cannot reliably open VideoCapture from a freshly
        # spawned daemon thread — the device is acquired but the pipeline
        # never starts, producing the
        #     [WARN cap_gstreamer.cpp] GStreamer: pipeline have not been created
        # warning and a black/empty MJPEG feed. The original hackathon code
        # opened the device in the request thread, so we mirror that.
        self._cap = cv2.VideoCapture(self._src)
        if not self._cap.isOpened():
            self._cap.release()
            self._cap = None
            raise RuntimeError(
                f"Could not open camera at src={self._src!r} — "
                f"check that the webcam is not in use and that the OS has "
                f"granted camera permission to this Python process."
            )
        self._thread = threading.Thread(
            target=self._run,
            name=f"CameraWorker-{self.session_id}",
            daemon=True,
        )
        self._thread.start()

    def _put_drop_oldest(self, q, item):
        # Bounded-queue producer with drop-oldest-on-full semantics so a slow
        # consumer (browser) does not stall the camera loop.
        try:
            q.put_nowait(item)
        except queue.Full:
            try:
                q.get_nowait()
            except queue.Empty:
                pass
            try:
                q.put_nowait(item)
            except queue.Full:
                pass

    def _run(self):
        exercise = self._exercise_cls(self._perceiver)
        try:
            while not self._stop_event.is_set():
                ret, frame = self._cap.read()
                if not ret:
                    break
                frame = cv2.flip(frame, 1)
                result = exercise.process(frame)

                # Pose overlay — after exercise.process() so perceiver.keypoints
                # is populated. collect() returns one row per keypoint as
                # [y_pixel, x_pixel, confidence]. Drawer skips low-confidence
                # points; on a missed-detection frame this is a near no-op.
                disp = frame
                if self._perceiver.keypoints is not None:
                    try:
                        kps = self._perceiver.collect(range(17), frameShape=frame.shape)
                        disp = draw_pose(frame, kps)
                    except Exception:
                        disp = frame  # never let an overlay glitch break the stream

                ok, jpeg = cv2.imencode('.jpg', disp)
                if ok:
                    self._put_drop_oldest(self.frame_queue, jpeg.tobytes())
                self._put_drop_oldest(self.data_queue, result)
        finally:
            if self._cap is not None:
                self._cap.release()
                self._cap = None

    def stop(self):
        self._stop_event.set()
        if self._thread is not None:
            self._thread.join(timeout=STOP_JOIN_TIMEOUT)


class CameraService:
    """Per-session CameraWorker registry. One process owns one CameraService."""

    def __init__(self, camera_index=0):
        self._workers = {}
        self._lock = threading.Lock()
        self._camera_index = camera_index

    def start_session(self, session_id, exercise_name, perceiver, exercise_map):
        if exercise_name not in exercise_map:
            raise ValueError(f"Unknown exercise: {exercise_name}")
        exercise_cls = exercise_map[exercise_name]

        # Pop an existing worker for this session inside the lock, but call
        # .stop() OUTSIDE the lock — joining a daemon thread while holding the
        # registry lock would deadlock if the worker tries to talk back.
        # (Pitfall 1 from PITFALLS.md.)
        existing = None
        with self._lock:
            existing = self._workers.pop(session_id, None)
        if existing is not None:
            existing.stop()

        worker = CameraWorker(
            session_id, exercise_name, perceiver, exercise_cls, src=self._camera_index,
        )
        worker.start()
        with self._lock:
            self._workers[session_id] = worker
        return worker

    def stop_session(self, session_id):
        existing = None
        with self._lock:
            existing = self._workers.pop(session_id, None)
        if existing is not None:
            existing.stop()
            return True
        return False

    def _get_worker(self, session_id):
        with self._lock:
            return self._workers.get(session_id)

    def get_frame(self, session_id):
        worker = self._get_worker(session_id)
        if worker is None:
            return None
        try:
            return worker.frame_queue.get(timeout=FRAME_GET_TIMEOUT)
        except queue.Empty:
            return None

    def get_latest_data(self, session_id):
        worker = self._get_worker(session_id)
        if worker is None:
            return None
        latest = None
        while True:
            try:
                latest = worker.data_queue.get_nowait()
            except queue.Empty:
                break
        return latest
