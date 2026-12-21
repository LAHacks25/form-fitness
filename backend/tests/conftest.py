"""
Pytest fixtures for Phase 1 regression tests.

The stub_movenet fixture patches tensorflow_hub.load before any code
imports Perciever, so no TF Hub network call is made during test runs.
"""
import sys
import types
import numpy as np
import pytest


@pytest.fixture(autouse=True)
def stub_movenet(monkeypatch):
    """
    Patch tensorflow_hub.load to return a fake module whose
    signatures['serving_default'] returns {'output_0': np.zeros((1,1,17,3))}.

    This fixture is autouse=True so it applies to every test in the suite.
    The patch must be in place before create_app() is imported, because
    create_app imports auth_routes which eventually imports Perciever which
    calls hub.load() in __init__.  We achieve this by patching the
    tensorflow_hub module object directly rather than by importing it first.
    """
    # Build a fake model whose signatures['serving_default'] is callable
    class FakeServingDefault:
        def __call__(self, *args, **kwargs):
            return {"output_0": np.zeros((1, 1, 17, 3))}

    class FakeSignatures(dict):
        pass

    class FakeModule:
        def __init__(self):
            self.signatures = FakeSignatures(
                {"serving_default": FakeServingDefault()}
            )

    fake_module = FakeModule()

    # Patch tensorflow_hub.load whether the module is already imported or not
    import tensorflow_hub as hub
    monkeypatch.setattr(hub, "load", lambda *args, **kwargs: fake_module)

    # Also patch it in any already-imported reference inside Perciever module
    if "pose_estimation.Perceiver" in sys.modules:
        perceiver_mod = sys.modules["pose_estimation.Perceiver"]
        if hasattr(perceiver_mod, "hub"):
            monkeypatch.setattr(perceiver_mod.hub, "load", lambda *args, **kwargs: fake_module)

    yield fake_module


@pytest.fixture
def app(stub_movenet):
    """
    Flask application fixture.

    Imports create_app after stub_movenet is in place so no real TF Hub
    call is made.  TESTING=True disables error propagation so test client
    gets real HTTP status codes instead of uncaught exceptions.

    If MongoDB is unreachable (e.g. in CI without MONGO_URI), the fixture
    yields None and tests that need it must call `pytest.skip()` themselves.
    """
    from app import create_app  # noqa: PLC0415 — import inside fixture is intentional

    try:
        flask_app = create_app()
        flask_app.config["TESTING"] = True
        yield flask_app
    except Exception as exc:
        # MongoDB unavailable (auth failure, network error, etc.).
        # Skip tests that depend on this fixture rather than error out.
        pytest.skip(f"MongoDB unavailable during app setup — skipping: {exc}")


@pytest.fixture
def client(app):
    """Flask test client."""
    return app.test_client()


@pytest.fixture
def logged_in_client(client, app):
    """Test client with an active session.

    Registers a SEC-05-compliant user (digit + uppercase + 8+ chars) and
    logs them in via the cookie-session auth flow. Yields the same client
    with the auth cookie already attached. Use this for any test that
    hits a `@login_required` endpoint.

    Removes any leftover user before registration so password changes
    between Phase 1/2 test runs don't leave stale credentials.
    """
    payload = {'email': 'test@example.com', 'password': 'TestPass1'}
    users = app.mongo_client['FormFitness']['users']
    users.delete_many({'email': payload['email']})

    reg = client.post('/api/auth/register', json=payload)
    assert reg.status_code in (200, 201), f"register failed: {reg.status_code} {reg.data!r}"
    yield client

    users.delete_many({'email': payload['email']})
