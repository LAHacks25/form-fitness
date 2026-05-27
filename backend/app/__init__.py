import os

import certifi
import tensorflow_hub as hub
from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS
from pymongo.mongo_client import MongoClient
from pydantic import ValidationError

from .blueprints.auth import auth_bp
from .blueprints.camera import camera_bp
from .blueprints.main import main_bp
from .blueprints.workout import workout_bp
from .extensions import bcrypt, login_manager
from .models.user import User
from .repositories.user_repository import UserRepository
from .repositories.workout_repository import WorkoutRepository
from .services.auth_service import AuthService
from .services.camera_service import CameraService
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

    from pose_estimation.Perceiver import Perciever
    from pose_estimation.exercises.pushups import Pushups
    from pose_estimation.exercises.legraise import LegRaise
    from pose_estimation.exercises.shoulderpress import ShoulderPress

    # Phase 5: expose movenet_module so pose_ws.py can build per-connection
    # Perciever instances via current_app.movenet_module (Pitfall 2 — the
    # shared app.perceiver below must NOT be used by the WS handler).
    app.movenet_module = movenet_module
    app.perceiver = Perciever(movenet_module)
    app.exercise_map = {
        'pushups': Pushups,
        'legraise': LegRaise,
        'shoulderpress': ShoulderPress,
    }
    # NOTE: app.perceiver and app.camera_service are kept here intentionally
    # through Wave 1. The still-registered camera_bp (send_string / video_feed)
    # references current_app.perceiver and current_app.camera_service. Removing
    # them now would break those routes before Plan 03 (Wave 2) tears them down.
    # The WS handler in pose_ws.py does NOT use app.perceiver — it creates its
    # own per-connection Perceiver. (Decision logged: kept-until-Plan-03.)
    app.camera_service = CameraService(camera_index=app.config.get('CAMERA_INDEX', 0))

    # --- Mongo ------------------------------------------------------------
    # Conditional TLS: Atlas URIs (mongodb+srv://) require TLS; local mongo:7.0
    # (mongodb://) does not present a certificate and will reject a TLS handshake.
    mongo_uri = app.config.get('MONGO_URI', '')
    _use_tls = mongo_uri.startswith('mongodb+srv://')
    if _use_tls:
        client = MongoClient(mongo_uri, tls=True, tlsCAFile=certifi.where())
    else:
        client = MongoClient(mongo_uri)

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

    # Phase 5: flask-sock initialization (T-05-03 — 8 MB DoS cap, Pitfall 3)
    from .extensions import sock  # noqa: PLC0415 (local import for clarity)
    sock.init_app(app)
    app.config['SOCK_SERVER_OPTIONS'] = {'max_message_size': 8 * 1024 * 1024}

    # SEC-07 — API-only unauthorized handler. Return JSON 401 instead of the
    # Flask-Login default 302 redirect; a 302 would silently kill MJPEG/SSE
    # streams (the browser follows the redirect mid-stream and gets HTML).
    @login_manager.unauthorized_handler
    def _unauthorized():
        return jsonify(error='Authentication required'), 401

    @login_manager.user_loader
    def load_user(user_id):
        return User.get_by_id(user_id, user_col)

    # SEC-01 — origin allowlist from CORS_ORIGINS env (comma-separated).
    # Default to the Vite dev server origin. Phase 3 may disable this entirely
    # behind a same-origin nginx reverse proxy.
    _cors_raw = os.getenv('CORS_ORIGINS', 'http://localhost:5173')
    _cors_origins = [o.strip() for o in _cors_raw.split(',') if o.strip()]
    CORS(app, origins=_cors_origins, supports_credentials=True)

    # --- Pydantic ValidationError -> 422 (REF-06) -------------------------
    @app.errorhandler(ValidationError)
    def _handle_pydantic(exc):
        # include_context=False strips raw ValueError objects from ctx — they
        # are not JSON-serializable. The user-facing `msg` and `loc` fields
        # remain, which is what callers need.
        return jsonify({'errors': exc.errors(include_url=False, include_context=False)}), 422

    # --- Blueprints -------------------------------------------------------
    app.register_blueprint(main_bp)
    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(workout_bp)
    app.register_blueprint(camera_bp)
    # Phase 5: import pose_ws to trigger @sock.route('/api/pose') registration.
    # flask-sock routes attach to the Sock singleton directly — they do NOT
    # appear in app.url_map. Importing the module is sufficient to register.
    from .blueprints import pose_ws  # noqa: F401, PLC0415

    return app
