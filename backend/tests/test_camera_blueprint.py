"""Integration tests for the camera blueprint (REF-12 endpoint rename +
SEC-07 @login_required + create_app wiring).

The autouse `stub_movenet` fixture in conftest.py prevents real TF Hub
calls. The `app` fixture skips if Mongo is unreachable.

After Phase 2 SEC-07, the four camera routes (video_feed, stop_camera,
send_string, exercise_data_stream) require auth — use `logged_in_client`
for tests that should reach the route body.
"""
from unittest.mock import MagicMock


# --- create_app wiring (REF-03) — does not hit camera routes ----------------

def test_create_app_wires_camera_service_and_perceiver(app):
    """REF-03: app.perceiver and app.camera_service must be set after create_app()."""
    assert hasattr(app, 'perceiver'), "create_app() must attach app.perceiver"
    assert hasattr(app, 'camera_service'), "create_app() must attach app.camera_service"
    assert hasattr(app, 'exercise_map'), "create_app() must attach app.exercise_map"
    assert set(app.exercise_map.keys()) == {'pushups', 'legraise', 'shoulderpress'}


# --- REF-12 legacy endpoint absence -----------------------------------------

def test_old_pushup_data_stream_endpoint_is_gone(client):
    """REF-12: legacy /api/pushup_data_stream must 404 (route not registered;
    Flask returns 404 before any auth check runs)."""
    resp = client.get('/api/pushup_data_stream')
    assert resp.status_code == 404


# --- SEC-07 unauthenticated-access guards (4 routes -> JSON 401) ------------

def test_video_feed_requires_auth(client):
    resp = client.get('/api/video_feed')
    assert resp.status_code == 401, f"expected 401, got {resp.status_code}"
    assert resp.is_json
    assert 'error' in resp.get_json()


def test_stop_camera_requires_auth(client):
    resp = client.get('/api/stop_camera')
    assert resp.status_code == 401
    assert resp.is_json
    assert 'error' in resp.get_json()


def test_send_string_requires_auth(client):
    resp = client.post('/api/send_string', json={'message': 'pushups'})
    assert resp.status_code == 401
    assert resp.is_json
    assert 'error' in resp.get_json()


def test_exercise_data_stream_requires_auth(client):
    resp = client.get('/api/exercise_data_stream')
    assert resp.status_code == 401
    assert resp.is_json
    assert 'error' in resp.get_json()


# --- Authenticated-path behavior (logged_in_client + mocked camera_service) -

def test_exercise_data_stream_is_text_event_stream(logged_in_client, app):
    """REF-12: SSE mimetype + streaming-safe headers."""
    resp = logged_in_client.get('/api/exercise_data_stream')
    assert resp.headers['Content-Type'].startswith('text/event-stream')
    assert resp.headers.get('X-Accel-Buffering') == 'no'
    assert resp.headers.get('Cache-Control') == 'no-cache'
    resp.close()


def test_send_string_rejects_invalid_exercise(logged_in_client, app):
    """ExerciseSelectRequest (Literal) → pydantic ValidationError → global 422."""
    app.camera_service.start_session = MagicMock()
    resp = logged_in_client.post('/api/send_string', json={'message': 'yoga'})
    assert resp.status_code == 422
    app.camera_service.start_session.assert_not_called()


def test_send_string_starts_session_for_valid_exercise(logged_in_client, app):
    """Valid exercise calls camera_service.start_session with the logged-in
    user's id (SEC-07: _session_id() now returns str(current_user.id))."""
    app.camera_service.start_session = MagicMock()
    resp = logged_in_client.post('/api/send_string', json={'message': 'pushups'})
    assert resp.status_code == 200
    app.camera_service.start_session.assert_called_once()
    args, _ = app.camera_service.start_session.call_args
    # session_id is now str(current_user.id) — Mongo ObjectId hex (24 chars)
    assert isinstance(args[0], str) and args[0] != 'default'
    assert args[1] == 'pushups'


def test_stop_camera_calls_stop_session(logged_in_client, app):
    """SEC-07: stop_session is called with the logged-in user's id."""
    app.camera_service.stop_session = MagicMock(return_value=True)
    resp = logged_in_client.get('/api/stop_camera')
    assert resp.status_code == 200
    app.camera_service.stop_session.assert_called_once()
    args, _ = app.camera_service.stop_session.call_args
    assert isinstance(args[0], str) and args[0] != 'default'


def test_video_feed_returns_mjpeg_mimetype(logged_in_client, app):
    """REF-01/02: MJPEG mimetype with auth. Generator not consumed (no webcam)."""
    resp = logged_in_client.get('/api/video_feed')
    assert resp.headers['Content-Type'].startswith('multipart/x-mixed-replace')
    resp.close()
