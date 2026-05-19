import os
from dotenv import load_dotenv

from app.config_keys import MOVENET_MODEL_DEFAULT

load_dotenv()


class Config:
    SECRET_KEY = os.getenv('SECRET_KEY')
    MONGO_URI = os.getenv('MONGO_URI')
    DEBUG = True
    MOVENET_MODEL_PATH = os.getenv('MOVENET_MODEL_PATH', MOVENET_MODEL_DEFAULT)
