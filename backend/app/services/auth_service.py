"""AuthService — registration, authentication, and profile updates. ZERO Flask imports."""
from pymongo.errors import DuplicateKeyError

from ..models.user import User
from ..repositories.user_repository import UserRepository


class AuthService:
    def __init__(self, user_repo: UserRepository, bcrypt):
        self._repo = user_repo
        self._bcrypt = bcrypt

    @staticmethod
    def _normalize_email(email: str) -> str:
        return email.strip().lower()

    def register(self, email: str, password: str) -> User:
        normalized = self._normalize_email(email)
        if self._repo.find_by_email_raw(normalized):
            raise ValueError('Email already registered')
        hashed = self._bcrypt.generate_password_hash(password).decode('utf-8')
        try:
            return self._repo.create({'email': normalized, 'password': hashed})
        except DuplicateKeyError:
            raise ValueError('Email already registered')

    def authenticate(self, email: str, password: str):
        normalized = self._normalize_email(email)
        doc = self._repo.find_by_email_raw(normalized)
        if not doc:
            return None
        if not self._bcrypt.check_password_hash(doc['password'], password):
            return None
        return User(doc)

    def update_profile(self, user_id: str, username: str) -> bool:
        return self._repo.update_profile(user_id, {'username': username})
