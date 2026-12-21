"""Pydantic schemas for workout CRUD."""
from typing import List, Optional

from pydantic import BaseModel, Field, field_validator


class ExerciseItem(BaseModel):
    exercise: str = Field(..., min_length=1, max_length=80)
    sets: int = Field(..., ge=1, le=200)
    reps: int = Field(..., ge=1, le=10000)

    @field_validator('exercise')
    @classmethod
    def exercise_not_blank(cls, v: str) -> str:
        trimmed = v.strip()
        if not trimmed:
            raise ValueError('Exercise name cannot be blank')
        return trimmed


# Backwards-compatible alias for earlier imports
ExerciseEntry = ExerciseItem


class WorkoutCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    date: str = Field(..., min_length=1, max_length=40)
    exercises: List[ExerciseItem] = Field(default_factory=list, max_length=50)

    @field_validator('title', 'date')
    @classmethod
    def not_blank(cls, v: str) -> str:
        trimmed = v.strip()
        if not trimmed:
            raise ValueError('Field cannot be blank')
        return trimmed


class WorkoutUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=120)
    date: Optional[str] = Field(default=None, min_length=1, max_length=40)
    exercises: Optional[List[ExerciseItem]] = Field(default=None, max_length=50)

    @field_validator('title', 'date')
    @classmethod
    def not_blank_if_provided(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        trimmed = v.strip()
        if not trimmed:
            raise ValueError('Field cannot be blank')
        return trimmed
