"""SEC-05 pydantic schema validation tests.

Pure pydantic — no Flask, no `app` fixture (avoids Phase 1's local
verification gap). Tests 6 and 7 are the load-bearing legacy-user guards
on LoginRequest.
"""
import pytest
from pydantic import ValidationError

from app.schemas.auth import LoginRequest, RegisterRequest


@pytest.mark.fast
def test_register_accepts_strong_password():
    r = RegisterRequest.model_validate({'email': 'a@b.com', 'password': 'Abcdef12'})
    assert r.email == 'a@b.com'
    assert r.password == 'Abcdef12'


@pytest.mark.fast
def test_register_rejects_short_password():
    with pytest.raises(ValidationError) as exc:
        RegisterRequest.model_validate({'email': 'a@b.com', 'password': 'Abc12'})
    msgs = [e['msg'] for e in exc.value.errors()]
    assert any('8 characters' in m for m in msgs), f"Expected '8 characters' in {msgs!r}"


@pytest.mark.fast
def test_register_rejects_password_without_digit():
    with pytest.raises(ValidationError) as exc:
        RegisterRequest.model_validate({'email': 'a@b.com', 'password': 'Abcdefgh'})
    msgs = [e['msg'] for e in exc.value.errors()]
    assert any('digit' in m for m in msgs), f"Expected 'digit' in {msgs!r}"


@pytest.mark.fast
def test_register_rejects_password_without_uppercase():
    with pytest.raises(ValidationError) as exc:
        RegisterRequest.model_validate({'email': 'a@b.com', 'password': 'abcdef12'})
    msgs = [e['msg'] for e in exc.value.errors()]
    assert any('uppercase' in m for m in msgs), f"Expected 'uppercase' in {msgs!r}"


@pytest.mark.fast
def test_register_rejects_invalid_email():
    with pytest.raises(ValidationError):
        RegisterRequest.model_validate({'email': 'not-an-email', 'password': 'Abcdef12'})


@pytest.mark.fast
def test_login_accepts_weak_password():
    """Legacy-user guard: a short/simple password must still construct a LoginRequest.

    If anyone adds length or complexity validators to LoginRequest, this fails.
    """
    r = LoginRequest.model_validate({'email': 'a@b.com', 'password': 'abc'})
    assert r.email == 'a@b.com'
    assert r.password == 'abc'


@pytest.mark.fast
def test_login_rejects_empty_password():
    """SEC-05 non-empty clause: empty-string password is rejected before bcrypt."""
    with pytest.raises(ValidationError) as exc:
        LoginRequest.model_validate({'email': 'a@b.com', 'password': ''})
    msgs = [e['msg'] for e in exc.value.errors()]
    assert any('required' in m.lower() for m in msgs), f"Expected 'required' in {msgs!r}"
