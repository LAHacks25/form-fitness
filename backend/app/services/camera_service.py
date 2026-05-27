"""
CameraService — per-WebSocket-connection exercise state registry.

Phase 5: The device-polling worker class and OpenCV acquisition path have been
removed entirely. Exercise instances now live for the duration of a single WS
connection, instantiated directly in the pose_ws handler. This class is retained
as a namespace stub in case per-user session metadata is needed later.

No Flask imports allowed in this module (REF-04 service-layer constraint).
"""
import threading


class CameraService:
    """Stub registry — Phase 5: no device state; per-connection exercise
    instances live in pose_ws.py handler scope, not here."""

    def __init__(self):
        self._lock = threading.Lock()
        # Reserved for future per-user session metadata (e.g., rep totals, history)
