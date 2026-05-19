"""
Integration tests for the camera blueprint (REF-12 endpoint rename,
plus create_app() wiring verification).

The autouse `stub_movenet` fixture in conftest.py ensures the test client's
create_app() does not make a real TF Hub call. The `app` fixture also
skips if Mongo is unreachable in CI.
"""
from unittest.mock import MagicMock


def test_create_app_wires_camera_service_and_perceiver(app):
    """REF-03: app.perceiver and app.camera_service must be set after create_app()."""
    assert hasattr(app, 'perceiver'), "create_app() must attach app.perceiver"
    assert hasattr(app, 'camera_service'), "create_app() must attach app.camera_service"
    assert hasattr(app, 'exercise_map'), "create_app() must attach app.exercise_map"
    assert set(app.exercise_map.keys()) == {'pushups', 'legraise', 'shoulderpress'}


def test_exercise_data_stream_is_text_event_stream(client, app):
    """REF-12: new endpoint exists with the correct mimetype."""
    resp = client.get('/api/exercise_data_stream')
    assert resp.headers['Content-Type'].startswith('text/event-stream')
    # Belt-and-suspenders streaming headers (PITFALLS.md Pattern 3)
    assert resp.headers.get('X-Accel-Buffering') == 'no'
    assert resp.headers.get('Cache-Control') == 'no-cache'
    resp.close()


def test_old_pushup_data_stream_endpoint_is_gone(client, app):
    """REF-12: legacy /api/pushup_data_stream must 404."""
    resp = client.get('/api/pushup_data_stream')
    assert resp.status_code == 404


def test_send_string_rejects_invalid_exercise(client, app):
    """Invalid exercise name returns 400 without touching camera_service."""
    app.camera_service.start_session = MagicMock()
    resp = client.post('/api/send_string', json={'message': 'yoga'})
    assert resp.status_code == 400
    app.camera_service.start_session.assert_not_called()


def test_send_string_starts_session_for_valid_exercise(client, app):
    """Valid exercise calls camera_service.start_session — no real camera needed."""
    app.camera_service.start_session = MagicMock()
    resp = client.post('/api/send_string', json={'message': 'pushups'})
    assert resp.status_code == 200
    app.camera_service.start_session.assert_called_once()
    args, _ = app.camera_service.start_session.call_args
    assert args[0] == 'default'  # session_id seam — Phase 2 SEC-07 changes this
    assert args[1] == 'pushups'


def test_stop_camera_calls_stop_session(client, app):
    """GET /api/stop_camera delegates to camera_service.stop_session."""
    app.camera_service.stop_session = MagicMock(return_value=True)
    resp = client.get('/api/stop_camera')
    assert resp.status_code == 200
    app.camera_service.stop_session.assert_called_once_with('default')


def test_video_feed_returns_mjpeg_mimetype(client, app):
    """REF-01/02: /api/video_feed returns the MJPEG mimetype.

    We do NOT consume the generator (no real webcam in tests). Just verify
    the route is wired and the mimetype is right.
    """
    resp = client.get('/api/video_feed')
    assert resp.headers['Content-Type'].startswith('multipart/x-mixed-replace')
    resp.close()
