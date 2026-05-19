"""AuthService — registration and credential authentication. ZERO Flask imports."""
from ..models.user import User
from ..repositories.user_repository import UserRepository


class AuthService:
    def __init__(self, user_repo: UserRepository, bcrypt):
        self._repo = user_repo
        self._bcrypt = bcrypt

    def register(self, email: str, password: str) -> User:
        if self._repo.find_by_email_raw(email):
            raise ValueError('Email already registered')
        hashed = self._bcrypt.generate_password_hash(password).decode('utf-8')
        return self._repo.create({'email': email, 'password': hashed})

    def authenticate(self, email: str, password: str):
        doc = self._repo.find_by_email_raw(email)
        if not doc:
            return None
        if not self._bcrypt.check_password_hash(doc['password'], password):
            return None
        return User(doc)
