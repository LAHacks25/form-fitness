"""Pydantic schema for the exercise-selection endpoint."""
from typing import Literal

from pydantic import BaseModel


class ExerciseSelectRequest(BaseModel):
    message: Literal['pushups', 'legraise', 'shoulderpress']
