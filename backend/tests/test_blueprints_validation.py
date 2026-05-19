"""Integration tests for the global ValidationError -> 422 handler (REF-06)
and the upgraded send_string handler in the camera blueprint.

Notes:
- Uses the `client` / `app` fixtures from conftest.py — autouse stub_movenet
  prevents any real TF Hub call.
- Tests skip via the conftest's exception handler if MongoDB is unreachable.
"""
from unittest.mock import MagicMock


def _422_body_has_errors(resp):
    assert resp.status_code == 422
    data = resp.get_json()
    assert isinstance(data, dict)
    assert 'errors' in data
    assert isinstance(data['errors'], list)


def test_register_empty_body_returns_422(client):
    resp = client.post('/api/auth/register', json={})
    _422_body_has_errors(resp)


def test_register_bad_email_returns_422(client):
    resp = client.post('/api/auth/register', json={'email': 'not-an-email', 'password': 'longpassword'})
    _422_body_has_errors(resp)


def test_register_short_password_returns_422(client):
    resp = client.post('/api/auth/register', json={'email': 'a@b.com', 'password': 'short'})
    _422_body_has_errors(resp)


def test_login_malformed_returns_422(client):
    resp = client.post('/api/auth/login', json={})
    _422_body_has_errors(resp)


def test_send_string_invalid_exercise_returns_422(client, app):
    """Camera /api/send_string now uses pydantic — invalid messages 422 via global handler."""
    app.camera_service.start_session = MagicMock()
    resp = client.post('/api/send_string', json={'message': 'yoga'})
    _422_body_has_errors(resp)
    app.camera_service.start_session.assert_not_called()


def test_send_string_valid_exercise_returns_200(client, app):
    app.camera_service.start_session = MagicMock()
    resp = client.post('/api/send_string', json={'message': 'pushups'})
    assert resp.status_code == 200
    app.camera_service.start_session.assert_called_once()


def test_ping_endpoint(client):
    resp = client.get('/api/ping')
    assert resp.status_code == 200
    assert resp.get_json() == {'message': 'pong from Flask!'}
