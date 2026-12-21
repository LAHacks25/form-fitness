"""Unit tests for AuthService (REF-05)."""
from unittest.mock import MagicMock

import pytest

from app.models.user import User
from app.services.auth_service import AuthService


@pytest.fixture
def mock_bcrypt():
    bcrypt = MagicMock()
    bcrypt.generate_password_hash.return_value = b'hashed-bytes'
    return bcrypt


@pytest.fixture
def repo():
    return MagicMock()


@pytest.fixture
def svc(repo, mock_bcrypt):
    return AuthService(repo, mock_bcrypt)


def test_register_existing_email_raises(svc, repo):
    repo.find_by_email_raw.return_value = {'_id': 'x', 'email': 'taken@x.com', 'password': 'h'}
    with pytest.raises(ValueError):
        svc.register('taken@x.com', 'longpassword')


def test_register_new_email_calls_bcrypt_and_creates(svc, repo, mock_bcrypt):
    repo.find_by_email_raw.return_value = None
    repo.create.return_value = User({'_id': 'newid', 'email': 'new@x.com'})

    user = svc.register('new@x.com', 'longpassword')

    mock_bcrypt.generate_password_hash.assert_called_once_with('longpassword')
    repo.create.assert_called_once()
    create_arg = repo.create.call_args.args[0]
    assert create_arg['email'] == 'new@x.com'
    assert create_arg['password'] == 'hashed-bytes'
    assert user.email == 'new@x.com'


def test_authenticate_unknown_email_returns_none(svc, repo):
    repo.find_by_email_raw.return_value = None
    assert svc.authenticate('nobody@x.com', 'anything') is None


def test_authenticate_bad_password_returns_none(svc, repo, mock_bcrypt):
    repo.find_by_email_raw.return_value = {'_id': 'x', 'email': 'u@x.com', 'password': 'h'}
    mock_bcrypt.check_password_hash.return_value = False
    assert svc.authenticate('u@x.com', 'wrong') is None


def test_authenticate_valid_returns_user(svc, repo, mock_bcrypt):
    repo.find_by_email_raw.return_value = {'_id': 'x', 'email': 'u@x.com', 'password': 'h'}
    mock_bcrypt.check_password_hash.return_value = True
    user = svc.authenticate('u@x.com', 'right')
    assert user is not None
    assert user.email == 'u@x.com'
