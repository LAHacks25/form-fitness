"""Auth blueprint — thin HTTP adapter over current_app.auth_service.

Every handler is at most 15 lines (REF-04 budget). Pydantic ValidationError
raised here is caught by the global @app.errorhandler in create_app() and
returned as HTTP 422.
"""
from bson.objectid import ObjectId
from flask import Blueprint, current_app, jsonify, request
from flask_login import current_user, login_required, login_user, logout_user

from ..schemas.auth import LoginRequest, RegisterRequest


auth_bp = Blueprint('auth', __name__)


@auth_bp.post('/register')
def register():
    body = RegisterRequest.model_validate(request.get_json(force=True) or {})
    try:
        user = current_app.auth_service.register(body.email, body.password)
    except ValueError as exc:
        return jsonify({'error': str(exc)}), 400
    login_user(user)
    return jsonify({'message': 'Registration successful', 'user_id': user.id, 'email': user.email}), 201


@auth_bp.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'GET':
        return jsonify(error='Login required'), 401
    body = LoginRequest.model_validate(request.get_json(force=True) or {})
    user = current_app.auth_service.authenticate(body.email, body.password)
    if not user:
        return jsonify({'error': 'Invalid email or password'}), 401
    login_user(user)
    return jsonify({'message': 'Login successful', 'user_id': user.id, 'email': user.email}), 200


@auth_bp.get('/logout')
def logout():
    logout_user()
    return jsonify({'message': 'Logout successful'}), 200


@auth_bp.get('/profile')
@login_required
def profile():
    return jsonify({
        'id': current_user.id,
        'email': current_user.email,
        'username': getattr(current_user, 'username', None),
    })


@auth_bp.put('/update_profile')
@login_required
def update_profile():
    data = request.get_json(silent=True) or {}
    updates = {k: data[k] for k in ('username',) if k in data}
    if updates:
        users = current_app.mongo_client['FormFitness']['users']
        users.update_one({'_id': ObjectId(current_user.id)}, {'$set': updates})
    return jsonify({'message': 'Profile updated successfully'}), 200


@auth_bp.get('/check_auth')
def check_auth():
    if current_user.is_authenticated:
        return jsonify({
            'authenticated': True,
            'user': {
                'id': current_user.id,
                'email': current_user.email,
                'username': getattr(current_user, 'username', None),
            },
        }), 200
    return jsonify({'authenticated': False}), 200
