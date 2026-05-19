"""Unit tests for WorkoutService (REF-05) and pydantic schemas (REF-06)."""
from unittest.mock import MagicMock

import pytest
from pydantic import ValidationError

from app.services.workout_service import WorkoutService
from app.schemas.auth import RegisterRequest, LoginRequest
from app.schemas.camera import ExerciseSelectRequest
from app.schemas.workout import WorkoutCreateRequest


# ---------- WorkoutService delegation ----------

def test_list_for_user_delegates_to_repo():
    repo = MagicMock()
    repo.list_by_user.return_value = [{'id': '1', 'title': 'a', 'date': 'd', 'exercises': []}]
    svc = WorkoutService(repo)
    out = svc.list_for_user('user1')
    repo.list_by_user.assert_called_once_with('user1')
    assert out == [{'id': '1', 'title': 'a', 'date': 'd', 'exercises': []}]


def test_save_for_user_delegates_to_repo():
    repo = MagicMock()
    repo.insert_for_user.return_value = 'newid'
    svc = WorkoutService(repo)
    out = svc.save_for_user('user1', {'title': 'a', 'date': 'd', 'exercises': []})
    repo.insert_for_user.assert_called_once_with('user1', {'title': 'a', 'date': 'd', 'exercises': []})
    assert out == 'newid'


# ---------- Pydantic schema validation (REF-06 boundary) ----------

def test_register_request_empty_body_raises():
    with pytest.raises(ValidationError):
        RegisterRequest.model_validate({})


def test_register_request_bad_email_raises():
    with pytest.raises(ValidationError):
        RegisterRequest.model_validate({'email': 'not-an-email', 'password': 'longpassword'})


def test_register_request_short_password_raises():
    with pytest.raises(ValidationError):
        RegisterRequest.model_validate({'email': 'a@b.com', 'password': 'short'})


def test_register_request_valid_succeeds():
    r = RegisterRequest.model_validate({'email': 'a@b.com', 'password': 'longpassword'})
    assert r.email == 'a@b.com'
    assert r.password == 'longpassword'


def test_login_request_valid_succeeds_short_password_too():
    # login does NOT enforce min length — only credential match
    r = LoginRequest.model_validate({'email': 'a@b.com', 'password': 'x'})
    assert r.email == 'a@b.com'


def test_exercise_select_invalid_raises():
    with pytest.raises(ValidationError):
        ExerciseSelectRequest.model_validate({'message': 'yoga'})


def test_exercise_select_valid_succeeds():
    e = ExerciseSelectRequest.model_validate({'message': 'pushups'})
    assert e.message == 'pushups'


def test_workout_create_empty_raises():
    with pytest.raises(ValidationError):
        WorkoutCreateRequest.model_validate({})


def test_workout_create_valid_with_exercises():
    body = WorkoutCreateRequest.model_validate({
        'title': 'Leg day',
        'date': '2026-05-19',
        'exercises': [{'exercise': 'squat', 'sets': 3, 'reps': 10}],
    })
    assert body.title == 'Leg day'
    assert len(body.exercises) == 1
    assert body.exercises[0].sets == 3
