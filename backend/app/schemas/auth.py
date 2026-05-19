"""Pydantic schemas for /api/auth boundary validation.

Phase 1 minimum: email format + min password length so empty/malformed
bodies cleanly fall through the global ValidationError -> 422 handler.
Phase 2 (SEC-05) extends with stricter regex/format rules.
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


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
