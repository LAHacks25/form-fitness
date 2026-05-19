import os

from dotenv import load_dotenv
from flask import Flask
from flask_cors import CORS
from flask_login import LoginManager
from flask_bcrypt import Bcrypt
from pymongo.mongo_client import MongoClient
import certifi
import tensorflow_hub as hub

from .routes import main
from .auth_routes import auth
from .user_model import User


def create_app():
    # Load .env from backend/.env explicitly so the import path is unambiguous
    # regardless of the directory python was launched from. (Was disabled in the
    # hackathon codebase — see CONCERNS.md "load_dotenv() Disabled".)
    load_dotenv(os.path.join(os.path.dirname(__file__), '..', '.env'))

    app = Flask(__name__)
    app.config.from_object('config.Config')

    # --- MoveNet load-once (REF-03) ---------------------------------------
    # The model is loaded exactly once at app boot, shared across all worker
    # threads via constructor injection. Phase 3 overrides MOVENET_MODEL_PATH
    # to point at a baked local path inside the Docker image.
    model_path = app.config.get(
        'MOVENET_MODEL_PATH',
        'https://tfhub.dev/google/movenet/singlepose/lightning/4',
    )
    movenet_module = hub.load(model_path)

    from pose_estimation.Perceiver import Perciever
    from pose_estimation.exercises.pushups import Pushups
    from pose_estimation.exercises.legraise import LegRaise
    from pose_estimation.exercises.shoulderpress import ShoulderPress
    from .services.camera_service import CameraService

    app.perceiver = Perciever(movenet_module)
    app.exercise_map = {
        'pushups': Pushups,
        'legraise': LegRaise,
        'shoulderpress': ShoulderPress,
    }
    app.camera_service = CameraService()

    # --- Mongo ------------------------------------------------------------
    mongo_uri = app.config.get('MONGO_URI')
    client = MongoClient(mongo_uri, tls=True, tlsCAFile=certifi.where())

    try:
        client.admin.command('ping')
        print('Successfully connected to MongoDB')
    except Exception as e:
        print(e)

    app.mongo_client = client

    db = client['FormFitness']
    users_collection = db['users']
    users_collection.create_index('email', unique=True)

    bcrypt = Bcrypt(app)
    app.bcrypt = bcrypt

    login_manager = LoginManager(app)
    login_manager.login_view = 'auth.login'

    @login_manager.user_loader
    def load_user(user_id):
        users_collection = app.mongo_client['FormFitness']['users']
        return User.get_by_id(user_id, users_collection)

    CORS(app, supports_credentials=True)

    # --- Blueprints -------------------------------------------------------
    from .blueprints.camera import camera_bp
    app.register_blueprint(camera_bp)
    app.register_blueprint(main)
    app.register_blueprint(auth, url_prefix='/api/auth')

    return app
