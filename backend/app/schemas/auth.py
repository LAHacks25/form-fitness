"""Pydantic schemas for /api/auth boundary validation.

Phase 1 (REF-06): EmailStr + min password length on RegisterRequest;
bare EmailStr on LoginRequest. Empty/malformed bodies fall through the
global @app.errorhandler(ValidationError) and return HTTP 422.

Phase 2 (SEC-05):
- RegisterRequest gains digit + uppercase complexity validators (stricter
  defense at registration time) and bcrypt 72-byte max length guard.
- LoginRequest gains ONLY `password_not_empty` and bcrypt 72-byte max length
  validators so empty/oversized passwords are rejected before bcrypt is called.
  Legacy users with weak passwords must still authenticate — DO NOT add
  min-length or complexity validators here.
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
    def password_max_bytes(cls, v: str) -> str:
        if len(v.encode('utf-8')) > 72:
            raise ValueError('Password must be at most 72 bytes')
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

    @field_validator('password')
    @classmethod
    def password_max_bytes(cls, v: str) -> str:
        if len(v.encode('utf-8')) > 72:
            raise ValueError('Password must be at most 72 bytes')
        return v


class UpdateProfileRequest(BaseModel):
    username: str

    @field_validator('username')
    @classmethod
    def username_valid(cls, v: str) -> str:
        trimmed = v.strip()
        if not trimmed:
            raise ValueError('Username must be at least 1 character')
        if len(trimmed) > 60:
            raise ValueError('Username must be at most 60 characters')
        return trimmed
