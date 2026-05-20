"""
REF-08 regression test.

Asserts that GET /api/auth/profile returns HTTP 200 with a JSON body
containing the key "username" whose value is None — even for users who
were registered without a username field in MongoDB.

This test exercises a live MongoDB connection.  If MONGO_URI is unset or
the connection fails, the test is skipped rather than failing (acceptable
for CI environments without a database).
"""
import os
import pytest


# ---------------------------------------------------------------------------
# Helper: skip when MongoDB is unavailable
# ---------------------------------------------------------------------------

def _mongo_available(app) -> bool:
    """Return True if the app's MongoDB connection is reachable."""
    try:
        app.mongo_client.admin.command("ping")
        return True
    except Exception:
        return False


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

def test_profile_no_username_returns_200(client, app):
    """
    REF-08: /api/auth/profile should return 200 with username=null for a
    freshly registered user (User model has no username attribute).
    """
    if not _mongo_available(app):
        pytest.skip("MONGO_URI not configured or MongoDB unreachable — skipping live test")

    test_email = "ref08_regression@test.com"
    # SEC-05-compliant: 8+ chars, digit, uppercase
    test_password = "TestPassword123"
    users_collection = app.mongo_client["FormFitness"]["users"]

    # Teardown: remove test user regardless of test outcome
    try:
        # Register
        reg_resp = client.post(
            "/api/auth/register",
            json={"email": test_email, "password": test_password},
            content_type="application/json",
        )
        assert reg_resp.status_code == 201, (
            f"Registration failed: {reg_resp.get_data(as_text=True)}"
        )

        # Log in (session cookie set on client)
        login_resp = client.post(
            "/api/auth/login",
            json={"email": test_email, "password": test_password},
            content_type="application/json",
        )
        assert login_resp.status_code == 200, (
            f"Login failed: {login_resp.get_data(as_text=True)}"
        )

        # GET /api/auth/profile — must not raise AttributeError
        profile_resp = client.get("/api/auth/profile")
        assert profile_resp.status_code == 200, (
            f"Expected 200 from /profile, got {profile_resp.status_code}: "
            f"{profile_resp.get_data(as_text=True)}"
        )

        body = profile_resp.get_json()
        assert body is not None, "Profile endpoint returned no JSON body"
        assert "username" in body, (
            f"Expected 'username' key in profile response, got: {list(body.keys())}"
        )
        assert body["username"] is None, (
            f"Expected username=None for user without username field, got: {body['username']!r}"
        )
    finally:
        # Idempotent teardown
        users_collection.delete_many({"email": test_email})
