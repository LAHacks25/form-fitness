"""Pydantic schemas for workout CRUD."""
from typing import List

from pydantic import BaseModel


class ExerciseEntry(BaseModel):
    exercise: str
    sets: int
    reps: int


class WorkoutCreateRequest(BaseModel):
    title: str
    date: str
    exercises: List[ExerciseEntry] = []
