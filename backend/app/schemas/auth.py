"""Pydantic schemas for /api/auth boundary validation.

Phase 1 (REF-06): EmailStr + min password length on RegisterRequest;
bare EmailStr on LoginRequest. Empty/malformed bodies fall through the
global @app.errorhandler(ValidationError) and return HTTP 422.

Phase 2 (SEC-05):
- RegisterRequest gains digit + uppercase complexity validators (stricter
  defense at registration time).
- LoginRequest gains ONLY a `password_not_empty` validator so empty-string
  passwords are rejected before bcrypt is called. Legacy users with weak
  passwords must still authenticate — DO NOT add length/complexity here.
"""
from pydantic import BaseModel, EmailStr, field_validator


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str

    @field_validator('password')
    @classmethod
    def password_min_length(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError('Password must be at least 8 characters')
        return v

    @field_validator('password')
    @classmethod
    def password_has_digit(cls, v: str) -> str:
        if not any(c.isdigit() for c in v):
            raise ValueError('Password must contain at least one digit')
        return v

    @field_validator('password')
    @classmethod
    def password_has_uppercase(cls, v: str) -> str:
        if not any(c.isupper() for c in v):
            raise ValueError('Password must contain at least one uppercase letter')
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str

    @field_validator('password')
    @classmethod
    def password_not_empty(cls, v: str) -> str:
        # Only check for empty string — legacy users with weak passwords must
        # still log in (SEC-05 enforces complexity at registration only).
        if not v:
            raise ValueError('Password is required')
        return v
