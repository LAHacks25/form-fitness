"""
Unit tests for CameraService (REF-01, REF-02).

The real CameraWorker._run loop talks to cv2.VideoCapture(0) which needs
real webcam hardware. These tests inject a FakeCameraWorker via
monkeypatch so the dict + lock + drop-on-full semantics are exercised in
isolation, fast, and with no hardware dependency.
"""
import queue
import threading

import pytest

from app.services import camera_service as cs


class FakeCameraWorker:
    """Drop-in stand-in for CameraWorker — records start/stop, exposes queues."""

    instances = []

    def __init__(self, session_id, exercise_name, perceiver, exercise_cls, src=0):
        self.session_id = session_id
        self.exercise_name = exercise_name
        self.frame_queue = queue.Queue(maxsize=2)
        self.data_queue = queue.Queue(maxsize=10)
        self.started = False
        self.stopped = False
        FakeCameraWorker.instances.append(self)

    def start(self):
        self.started = True

    def stop(self):
        self.stopped = True


@pytest.fixture(autouse=True)
def reset_instances():
    FakeCameraWorker.instances.clear()
    yield
    FakeCameraWorker.instances.clear()


@pytest.fixture
def service(monkeypatch):
    monkeypatch.setattr(cs, "CameraWorker", FakeCameraWorker)
    return cs.CameraService()


@pytest.fixture
def exercise_map():
    return {"pushups": object, "legraise": object, "shoulderpress": object}


def test_start_session_registers_worker(service, exercise_map):
    worker = service.start_session("s1", "pushups", perceiver=object(), exercise_map=exercise_map)
    assert worker.started is True
    assert service._workers["s1"] is worker


def test_start_session_unknown_exercise_raises(service, exercise_map):
    with pytest.raises(ValueError):
        service.start_session("s1", "yoga", perceiver=object(), exercise_map=exercise_map)


def test_double_start_replaces_worker(service, exercise_map):
    """Calling start_session twice for the same session_id stops the old worker."""
    first = service.start_session("s1", "pushups", perceiver=object(), exercise_map=exercise_map)
    second = service.start_session("s1", "legraise", perceiver=object(), exercise_map=exercise_map)
    assert first is not second
    assert first.stopped is True
    assert service._workers["s1"] is second


def test_stop_session_removes_and_stops(service, exercise_map):
    worker = service.start_session("s1", "pushups", perceiver=object(), exercise_map=exercise_map)
    assert service.stop_session("s1") is True
    assert worker.stopped is True
    assert "s1" not in service._workers


def test_stop_session_unknown_returns_false(service):
    assert service.stop_session("missing") is False


def test_get_frame_unknown_session_returns_none(service):
    assert service.get_frame("missing") is None


def test_get_frame_delegates_to_worker_queue(service, exercise_map):
    worker = service.start_session("s1", "pushups", perceiver=object(), exercise_map=exercise_map)
    worker.frame_queue.put(b"FRAME_BYTES")
    assert service.get_frame("s1") == b"FRAME_BYTES"


def test_get_latest_data_drains_stale_entries(service, exercise_map):
    worker = service.start_session("s1", "pushups", perceiver=object(), exercise_map=exercise_map)
    worker.data_queue.put({"reps": 1})
    worker.data_queue.put({"reps": 2})
    worker.data_queue.put({"reps": 3})
    assert service.get_latest_data("s1") == {"reps": 3}


def test_get_latest_data_unknown_session_returns_none(service):
    assert service.get_latest_data("missing") is None


def test_stop_called_outside_lock(service, exercise_map):
    """
    Pitfall 1: pop from registry inside lock, call .stop() outside.
    Verify by hooking stop() to inspect lock state when invoked.
    """
    lock_was_held_during_stop = []

    class LockProbeWorker(FakeCameraWorker):
        def stop(self):
            lock_was_held_during_stop.append(service._lock.locked())
            super().stop()

    import app.services.camera_service as csm
    original = csm.CameraWorker
    csm.CameraWorker = LockProbeWorker
    try:
        service.start_session("s1", "pushups", perceiver=object(), exercise_map=exercise_map)
        # double-start triggers an inner stop on the previous worker
        service.start_session("s1", "legraise", perceiver=object(), exercise_map=exercise_map)
        # stop_session triggers another stop
        service.stop_session("s1")
    finally:
        csm.CameraWorker = original

    assert lock_was_held_during_stop, "stop() should have been observed at least once"
    assert all(state is False for state in lock_was_held_during_stop), (
        "stop() must be called OUTSIDE the registry lock (Pitfall 1)"
    )
