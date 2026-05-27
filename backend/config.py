"""Flask configuration — security-hardened (SEC-02/03/04)."""
import os

from dotenv import load_dotenv

from app.config_keys import MOVENET_MODEL_DEFAULT

load_dotenv()


SECRET_KEY = os.getenv('SECRET_KEY')
# SEC-03 — fail-fast assertion fires at import time, before create_app() can
# silently boot with an unsigned session. The helpful regen hint mirrors the
# command developers paste into a fresh terminal to mint a new secret.
assert SECRET_KEY, (
    "SECRET_KEY environment variable is required. Set it in backend/.env or "
    "generate a new one with: python -c 'import secrets; print(secrets.token_hex(32))'"
)


class Config:
    SECRET_KEY = SECRET_KEY
    MONGO_URI = os.getenv('MONGO_URI')
    DEBUG = os.getenv('FLASK_DEBUG', 'false').lower() == 'true'
    MOVENET_MODEL_PATH = os.getenv('MOVENET_MODEL_PATH', MOVENET_MODEL_DEFAULT)

    # SEC-02 — session cookie hardening
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = 'Lax'  # Not 'Strict' — Pitfall 10 (Vite dev proxy)
    SESSION_COOKIE_SECURE = os.getenv('FLASK_ENV') == 'production'
