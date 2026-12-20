"""Unit tests for backend hardening: auth, User.username, multi-app WS, /api/chat, JSON errors."""
import json
from unittest.mock import MagicMock

import cv2
import numpy as np
import pytest
from bson.objectid import ObjectId
from flask import Flask, jsonify
from pydantic import ValidationError
from pymongo.errors import DuplicateKeyError
from werkzeug.exceptions import HTTPException

from app.blueprints.auth import auth_bp
from app.blueprints.main import main_bp
from app.blueprints.pose_ws import pose_ws, register_pose_ws
from app.blueprints.workout import workout_bp
from app.extensions import bcrypt, login_manager, sock
from app.models.user import User
from app.schemas.auth import LoginRequest, RegisterRequest, UpdateProfileRequest
from app.services.auth_service import AuthService


# ---------------------------------------------------------------------------
# User model & Auth schemas / service hardening
# ---------------------------------------------------------------------------

@pytest.mark.fast
def test_user_model_loads_username():
    uid = ObjectId()
    u_with = User({'_id': uid, 'email': 'a@b.com', 'username': 'Blaze'})
    assert u_with.username == 'Blaze'

    u_without = User({'_id': uid, 'email': 'a@b.com'})
    assert u_without.username is None


@pytest.mark.fast
def test_password_72_byte_limit_and_update_profile_schema():
    # 72 ASCII bytes passes
    ok_pw = 'A1' + ('a' * 70)
    assert RegisterRequest.model_validate({'email': 'a@b.com', 'password': ok_pw}).password == ok_pw

    # 73 bytes fails on both Register and Login
    long_pw = 'A1' + ('a' * 71)
    with pytest.raises(ValidationError):
        RegisterRequest.model_validate({'email': 'a@b.com', 'password': long_pw})
    with pytest.raises(ValidationError):
        LoginRequest.model_validate({'email': 'a@b.com', 'password': long_pw})

    # Multi-byte UTF-8 > 72 bytes also rejected
    utf8_pw = 'A1' + ('é' * 36)  # 2 + 72 = 74 UTF-8 bytes
    with pytest.raises(ValidationError):
        RegisterRequest.model_validate({'email': 'a@b.com', 'password': utf8_pw})

    # UpdateProfileRequest trims and enforces 1..60 chars
    prof = UpdateProfileRequest.model_validate({'username': '  Coach  '})
    assert prof.username == 'Coach'

    with pytest.raises(ValidationError):
        UpdateProfileRequest.model_validate({'username': '   '})
    with pytest.raises(ValidationError):
        UpdateProfileRequest.model_validate({'username': 'x' * 61})


@pytest.mark.fast
def test_auth_service_normalizes_email_and_handles_duplicate_key():
    repo = MagicMock()
    mock_bcrypt = MagicMock()
    mock_bcrypt.generate_password_hash.return_value = b'hashed'
    mock_bcrypt.check_password_hash.return_value = True
    svc = AuthService(repo, mock_bcrypt)

    # Register normalizes email
    repo.find_by_email_raw.return_value = None
    repo.create.return_value = User({'_id': ObjectId(), 'email': 'user@example.com'})
    svc.register('  User@Example.COM  ', 'ValidPass1')
    repo.find_by_email_raw.assert_called_with('user@example.com')
    assert repo.create.call_args.args[0]['email'] == 'user@example.com'

    # Race-condition DuplicateKeyError becomes clean ValueError
    repo.create.side_effect = DuplicateKeyError('dup')
    with pytest.raises(ValueError, match='Email already registered'):
        svc.register('User@Example.com', 'ValidPass1')

    # Authenticate normalizes email
    repo.find_by_email_raw.return_value = {
        '_id': ObjectId(),
        'email': 'user@example.com',
        'password': 'h',
        'username': 'Tester',
    }
    user = svc.authenticate('  USER@Example.com ', 'ValidPass1')
    assert user is not None
    assert user.username == 'Tester'
    repo.find_by_email_raw.assert_called_with('user@example.com')


# ---------------------------------------------------------------------------
# Lightweight Flask app factory helper (no MongoDB required)
# ---------------------------------------------------------------------------

def _build_light_app(stub_movenet):
    from pose_estimation.exercises.pushups import Pushups
    from pose_estimation.exercises.legraise import LegRaise
    from pose_estimation.exercises.shoulderpress import ShoulderPress
    from pose_estimation.exercises.squats import Squats

    app = Flask(__name__)
    app.config.update(
        SECRET_KEY='test-secret',
        TESTING=True,
        CORS_ORIGINS=['http://localhost:5173'],
        SOCK_SERVER_OPTIONS={'max_message_size': 8 * 1024 * 1024, 'ping_interval': 20},
    )
    app.movenet_module = stub_movenet
    app.exercise_map = {
        'pushups': Pushups,
        'legraise': LegRaise,
        'shoulderpress': ShoulderPress,
        'squats': Squats,
    }
    app.auth_service = MagicMock()
    app.workout_service = MagicMock()

    bcrypt.init_app(app)
    login_manager.init_app(app)
    sock.init_app(app)

    test_user = User({'_id': ObjectId('507f1f77bcf86cd799439011'), 'email': 'u@test.com', 'username': 'Blaze'})

    @login_manager.user_loader
    def _load(uid):
        return test_user if uid == test_user.id else None

    @login_manager.unauthorized_handler
    def _unauth():
        return jsonify(error='Authentication required'), 401

    @app.errorhandler(ValidationError)
    def _handle_pydantic(exc):
        return jsonify({'errors': exc.errors(include_url=False, include_context=False)}), 422

    @app.errorhandler(HTTPException)
    def _handle_http(exc):
        return jsonify({'error': exc.description}), exc.code

    app.register_blueprint(main_bp)
    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(workout_bp)
    register_pose_ws(app, sock)
    return app, test_user


@pytest.mark.fast
def test_multi_app_pose_ws_registration(stub_movenet):
    """Every app instance receives /api/pose via register_pose_ws."""
    app1, _ = _build_light_app(stub_movenet)
    app2, _ = _build_light_app(stub_movenet)

    rules1 = [r.rule for r in app1.url_map.iter_rules()]
    rules2 = [r.rule for r in app2.url_map.iter_rules()]
    assert '/api/pose' in rules1
    assert '/api/pose' in rules2


@pytest.mark.fast
def test_http_exceptions_and_logout_post_and_chat_fallback(stub_movenet, monkeypatch):
    monkeypatch.delenv('GEMINI_API_KEY', raising=False)
    app, user = _build_light_app(stub_movenet)
    client = app.test_client()

    # 404 returns JSON
    resp_404 = client.get('/api/does-not-exist')
    assert resp_404.status_code == 404
    assert 'error' in resp_404.get_json()

    # 405 returns JSON
    resp_405 = client.delete('/api/ping')
    assert resp_405.status_code == 405
    assert 'error' in resp_405.get_json()

    # Malformed JSON returns JSON 400 (not HTML)
    resp_400 = client.post('/api/auth/login', data='{bad json', content_type='application/json')
    assert resp_400.status_code == 400
    assert 'error' in resp_400.get_json()

    # Logout accepts both GET and POST
    assert client.get('/api/auth/logout').status_code == 200
    assert client.post('/api/auth/logout').status_code == 200

    # Authenticated /api/chat returns Coach Blaze structured reply
    with client.session_transaction() as sess:
        sess['_user_id'] = user.id
    resp_chat = client.post('/api/chat', json={'message': 'How do I fix my squat depth?'})
    assert resp_chat.status_code == 200
    body = resp_chat.get_json()
    assert body['provider'] == 'coach_blaze'
    assert 'squat' in body['reply'].lower()

    # Authenticated PUT /api/auth/update_profile delegates to AuthService
    resp_prof = client.put('/api/auth/update_profile', json={'username': '  NewName  '})
    assert resp_prof.status_code == 200
    assert resp_prof.get_json()['username'] == 'NewName'
    app.auth_service.update_profile.assert_called_once_with(user.id, 'NewName')

    # Authenticated PUT & DELETE /api/workouts/<id>
    app.workout_service.update_for_user.return_value = True
    app.workout_service.delete_for_user.return_value = True
    assert client.put('/api/workouts/abc', json={'title': 'Updated'}).status_code == 200
    assert client.delete('/api/workouts/abc').status_code == 200

    app.workout_service.delete_for_user.return_value = False
    assert client.delete('/api/workouts/missing').status_code == 404


class _FakeWS:
    def __init__(self, messages):
        self._messages = list(messages)
        self.sent = []
        self.closed_message = None

    def receive(self, timeout=None):
        if not self._messages:
            return None
        return self._messages.pop(0)

    def send(self, payload):
        self.sent.append(json.loads(payload))

    def close(self, reason=None, message=None):
        self.closed_message = message


@pytest.mark.fast
def test_pose_ws_origin_switch_feedback_and_error_handling(stub_movenet):
    app, user = _build_light_app(stub_movenet)

    # 1. Disallowed origin is rejected
    ws_bad_origin = _FakeWS([])
    with app.test_request_context('/api/pose', headers={'Origin': 'http://evil.example'}):
        pose_ws(ws_bad_origin)
    assert ws_bad_origin.closed_message == 'Forbidden origin'

    # 2. Valid origin + authenticated: init pushups -> frame -> switch squats -> frame
    ok, buf = cv2.imencode('.jpg', np.zeros((64, 64, 3), dtype=np.uint8))
    assert ok
    frame_bytes = (1).to_bytes(8, 'little') + buf.tobytes()
    frame_bytes_2 = (2).to_bytes(8, 'little') + buf.tobytes()

    ws = _FakeWS([
        json.dumps({'exercise': 'pushups'}),
        frame_bytes,
        json.dumps({'exercise': 'squats'}),
        frame_bytes_2,
    ])
    with app.test_request_context('/api/pose', headers={'Origin': 'http://localhost:5173'}):
        from flask_login import login_user
        login_user(user)
        pose_ws(ws)

    assert len(ws.sent) == 3
    assert ws.sent[0]['frame_id'] == 1
    assert 'feedback' in ws.sent[0]
    assert ws.sent[1] == {'status': 'exercise_switched', 'exercise': 'squats'}
    assert ws.sent[2]['frame_id'] == 2
    assert 'feedback' in ws.sent[2]

    # 3. Exception inside exercise.process() returns process_failed instead of crashing
    class BrokenExercise:
        def __init__(self, perceiver):
            self.feedback = ''

        def process(self, frame):
            raise RuntimeError('boom')

    app.exercise_map['broken'] = BrokenExercise
    ws_err = _FakeWS([json.dumps({'exercise': 'broken'}), frame_bytes])
    with app.test_request_context('/api/pose', headers={'Origin': 'http://localhost:5173'}):
        from flask_login import login_user
        login_user(user)
        pose_ws(ws_err)

    assert ws_err.sent == [{'frame_id': 1, 'error': 'process_failed'}]
