import os

import certifi
import tensorflow_hub as hub
from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS
from pymongo.mongo_client import MongoClient
from pydantic import ValidationError
from werkzeug.exceptions import HTTPException

from .blueprints.auth import auth_bp
from .blueprints.main import main_bp
from .blueprints.pose_ws import register_pose_ws
from .blueprints.workout import workout_bp
from .extensions import bcrypt, login_manager, sock
from .models.user import User
from .repositories.user_repository import UserRepository
from .repositories.workout_repository import WorkoutRepository
from .services.auth_service import AuthService
from .services.workout_service import WorkoutService


def create_app():
    load_dotenv(os.path.join(os.path.dirname(__file__), '..', '.env'))

    app = Flask(__name__)
    app.config.from_object('config.Config')

    # --- MoveNet load-once (REF-03) ---------------------------------------
    model_path = app.config.get(
        'MOVENET_MODEL_PATH',
        'https://tfhub.dev/google/movenet/singlepose/lightning/4',
    )
    movenet_module = hub.load(model_path)

    from pose_estimation.exercises.pushups import Pushups
    from pose_estimation.exercises.legraise import LegRaise
    from pose_estimation.exercises.shoulderpress import ShoulderPress
    from pose_estimation.exercises.squats import Squats

    # Expose movenet_module so pose_ws.py can build per-connection
    # Perciever instances via current_app.movenet_module.
    app.movenet_module = movenet_module
    app.exercise_map = {
        'pushups': Pushups,
        'legraise': LegRaise,
        'shoulderpress': ShoulderPress,
        'squats': Squats,
    }

    # --- Mongo ------------------------------------------------------------
    # Conditional TLS: Atlas URIs (mongodb+srv://) require TLS; local mongo:7.0
    # (mongodb://) does not present a certificate and will reject a TLS handshake.
    mongo_uri = app.config.get('MONGO_URI') or ''
    _use_tls = mongo_uri.startswith('mongodb+srv://')
    if _use_tls:
        client = MongoClient(
            mongo_uri,
            tls=True,
            tlsCAFile=certifi.where(),
            serverSelectionTimeoutMS=5000,
        )
    else:
        client = MongoClient(mongo_uri, serverSelectionTimeoutMS=5000)

    try:
        client.admin.command('ping')
        print('Successfully connected to MongoDB')
    except Exception as e:
        print(e)

    app.mongo_client = client

    user_col = client['FormFitness']['users']
    user_col.create_index('email', unique=True)

    # --- Service layer wiring (REF-04 / REF-05) ---------------------------
    user_repo = UserRepository(user_col)
    workout_repo = WorkoutRepository(user_col)
    app.auth_service = AuthService(user_repo, bcrypt)
    app.workout_service = WorkoutService(workout_repo)

    # --- Extensions -------------------------------------------------------
    bcrypt.init_app(app)
    login_manager.init_app(app)
    app.bcrypt = bcrypt

    # Phase 5: flask-sock initialization (8 MB DoS cap + 20s ping keepalive)
    app.config['SOCK_SERVER_OPTIONS'] = {
        'max_message_size': 8 * 1024 * 1024,
        'ping_interval': 20,
    }
    sock.init_app(app)

    # SEC-07 — API-only unauthorized handler. Return JSON 401 instead of the
    # Flask-Login default 302 redirect.
    @login_manager.unauthorized_handler
    def _unauthorized():
        return jsonify(error='Authentication required'), 401

    @login_manager.user_loader
    def load_user(user_id):
        return User.get_by_id(user_id, user_col)

    # SEC-01 — origin allowlist from CORS_ORIGINS env (comma-separated).
    _cors_raw = os.getenv('CORS_ORIGINS', 'http://localhost:5173')
    _cors_origins = [o.strip() for o in _cors_raw.split(',') if o.strip()]
    app.config['CORS_ORIGINS'] = _cors_origins
    CORS(app, origins=_cors_origins, supports_credentials=True)

    # --- Pydantic ValidationError -> 422 (REF-06) -------------------------
    @app.errorhandler(ValidationError)
    def _handle_pydantic(exc):
        # include_context=False strips raw ValueError objects from ctx — they
        # are not JSON-serializable.
        return jsonify({'errors': exc.errors(include_url=False, include_context=False)}), 422

    # --- HTTPException -> JSON (400, 404, 405, etc.) ----------------------
    @app.errorhandler(HTTPException)
    def _handle_http_exception(exc):
        return jsonify({'error': exc.description}), exc.code

    # --- Blueprints -------------------------------------------------------
    app.register_blueprint(main_bp)
    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(workout_bp)
    register_pose_ws(app, sock)

    return app
