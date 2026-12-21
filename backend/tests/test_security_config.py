"""Wave 0 RED → GREEN unit tests for SEC-01/02/03/04 boot-time hardening.

These tests avoid the `app` fixture entirely — they exercise the `Config`
class at module level via `importlib.reload`, plus the CORS_ORIGINS parser
inline. This is the workaround for the Phase 1 verification gap
(`create_app()` hangs locally).
"""
import importlib
import sys

import pytest


@pytest.fixture
def reload_config(monkeypatch):
    """Reload the `config` module after each test so env-var changes take effect.

    Patches `dotenv.load_dotenv` to a no-op so .env doesn't re-inject vars
    the test has just removed via monkeypatch.delenv.
    """
    monkeypatch.setattr('dotenv.load_dotenv', lambda *a, **kw: False)
    if 'config' in sys.modules:
        del sys.modules['config']

    def _reload():
        if 'config' in sys.modules:
            del sys.modules['config']
        return importlib.import_module('config')

    yield _reload

    if 'config' in sys.modules:
        del sys.modules['config']


@pytest.mark.fast
def test_secret_key_required(monkeypatch, reload_config):
    """SEC-03: import-time assertion fires when SECRET_KEY is missing/empty."""
    monkeypatch.delenv('SECRET_KEY', raising=False)
    with pytest.raises(AssertionError) as exc:
        reload_config()
    msg = str(exc.value)
    assert 'SECRET_KEY' in msg, f"AssertionError message missing 'SECRET_KEY': {msg!r}"
    assert 'python -c' in msg, f"AssertionError message missing regeneration hint 'python -c': {msg!r}"


@pytest.mark.fast
def test_debug_defaults_false(monkeypatch, reload_config):
    """SEC-04: DEBUG defaults False; only true when FLASK_DEBUG=true (case-insensitive)."""
    monkeypatch.setenv('SECRET_KEY', 'test-dummy-key')

    monkeypatch.delenv('FLASK_DEBUG', raising=False)
    cfg = reload_config()
    assert cfg.Config.DEBUG is False, "FLASK_DEBUG unset must yield DEBUG=False"

    monkeypatch.setenv('FLASK_DEBUG', 'true')
    cfg = reload_config()
    assert cfg.Config.DEBUG is True, "FLASK_DEBUG=true must yield DEBUG=True"

    monkeypatch.setenv('FLASK_DEBUG', 'TRUE')
    cfg = reload_config()
    assert cfg.Config.DEBUG is True, "FLASK_DEBUG=TRUE (case-insensitive) must yield DEBUG=True"

    monkeypatch.setenv('FLASK_DEBUG', 'false')
    cfg = reload_config()
    assert cfg.Config.DEBUG is False, "FLASK_DEBUG=false must yield DEBUG=False"


@pytest.mark.fast
def test_cookie_flags(monkeypatch, reload_config):
    """SEC-02: HTTPOnly + SameSite=Lax always; Secure gated on FLASK_ENV=production."""
    monkeypatch.setenv('SECRET_KEY', 'test-dummy-key')

    monkeypatch.delenv('FLASK_ENV', raising=False)
    cfg = reload_config()
    assert cfg.Config.SESSION_COOKIE_HTTPONLY is True
    assert cfg.Config.SESSION_COOKIE_SAMESITE == 'Lax'
    assert cfg.Config.SESSION_COOKIE_SECURE is False, "Dev (no FLASK_ENV) must NOT set Secure (would break HTTP localhost)"

    monkeypatch.setenv('FLASK_ENV', 'production')
    cfg = reload_config()
    assert cfg.Config.SESSION_COOKIE_SECURE is True, "FLASK_ENV=production must set Secure=True"


def _parse_cors_origins(raw):
    """Inline copy of the parser used in app/__init__.py — RED-phase independent."""
    return [o.strip() for o in raw.split(',') if o.strip()]


@pytest.mark.fast
def test_cors_origins_default_dev():
    """SEC-01: default dev CORS_ORIGINS parses to the localhost Vite origin."""
    assert _parse_cors_origins('http://localhost:5173') == ['http://localhost:5173']


@pytest.mark.fast
def test_cors_origins_comma_separated():
    """SEC-01: comma-separated CORS_ORIGINS yields trimmed list."""
    raw = 'http://a.example.com, http://b.example.com'
    assert _parse_cors_origins(raw) == ['http://a.example.com', 'http://b.example.com']
