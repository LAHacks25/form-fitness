"""Unit tests for workout Pydantic bounds, WorkoutService, and WorkoutRepository CRUD."""
from unittest.mock import MagicMock

import pytest
from bson.objectid import ObjectId
from pydantic import ValidationError

from app.repositories.workout_repository import WorkoutRepository
from app.schemas.workout import ExerciseItem, WorkoutCreateRequest, WorkoutUpdateRequest
from app.services.workout_service import WorkoutService


# ---------------------------------------------------------------------------
# ExerciseItem bounds
# ---------------------------------------------------------------------------

@pytest.mark.fast
def test_exercise_item_valid_bounds():
    item = ExerciseItem.model_validate({'exercise': '  Pushups  ', 'sets': 1, 'reps': 1})
    assert item.exercise == 'Pushups'
    assert item.sets == 1
    assert item.reps == 1

    max_item = ExerciseItem.model_validate({'exercise': 'a' * 80, 'sets': 200, 'reps': 10000})
    assert max_item.sets == 200
    assert max_item.reps == 10000


@pytest.mark.fast
@pytest.mark.parametrize('payload', [
    {'exercise': '', 'sets': 3, 'reps': 10},
    {'exercise': '   ', 'sets': 3, 'reps': 10},
    {'exercise': 'x' * 81, 'sets': 3, 'reps': 10},
    {'exercise': 'Squats', 'sets': 0, 'reps': 10},
    {'exercise': 'Squats', 'sets': 201, 'reps': 10},
    {'exercise': 'Squats', 'sets': 3, 'reps': 0},
    {'exercise': 'Squats', 'sets': 3, 'reps': 10001},
])
def test_exercise_item_rejects_out_of_bounds(payload):
    with pytest.raises(ValidationError):
        ExerciseItem.model_validate(payload)


# ---------------------------------------------------------------------------
# WorkoutCreateRequest & WorkoutUpdateRequest bounds
# ---------------------------------------------------------------------------

@pytest.mark.fast
def test_workout_create_rejects_title_and_exercise_list_bounds():
    with pytest.raises(ValidationError):
        WorkoutCreateRequest.model_validate({'title': '   ', 'date': '2026-05-19'})

    with pytest.raises(ValidationError):
        WorkoutCreateRequest.model_validate({'title': 't' * 121, 'date': '2026-05-19'})

    too_many = [{'exercise': 'Pushups', 'sets': 3, 'reps': 10}] * 51
    with pytest.raises(ValidationError):
        WorkoutCreateRequest.model_validate({
            'title': 'Mega',
            'date': '2026-05-19',
            'exercises': too_many,
        })

    exact_max = [{'exercise': 'Pushups', 'sets': 3, 'reps': 10}] * 50
    valid = WorkoutCreateRequest.model_validate({
        'title': 'Max 50',
        'date': '2026-05-19',
        'exercises': exact_max,
    })
    assert len(valid.exercises) == 50


@pytest.mark.fast
def test_workout_update_request_partial_and_bounds():
    partial = WorkoutUpdateRequest.model_validate({'title': '  Updated Push Day  '})
    assert partial.model_dump(exclude_none=True) == {'title': 'Updated Push Day'}

    with pytest.raises(ValidationError):
        WorkoutUpdateRequest.model_validate({'title': '   '})

    with pytest.raises(ValidationError):
        WorkoutUpdateRequest.model_validate({
            'exercises': [{'exercise': 'Pushups', 'sets': 0, 'reps': 10}]
        })


# ---------------------------------------------------------------------------
# WorkoutService update & delete delegation
# ---------------------------------------------------------------------------

@pytest.mark.fast
def test_workout_service_update_and_delete_delegate():
    repo = MagicMock()
    repo.update_for_user.return_value = True
    repo.delete_for_user.return_value = True
    svc = WorkoutService(repo)

    assert svc.update_for_user('u1', 'w1', {'title': 'New'}) is True
    repo.update_for_user.assert_called_once_with('u1', 'w1', {'title': 'New'})

    assert svc.delete_for_user('u1', 'w1') is True
    repo.delete_for_user.assert_called_once_with('u1', 'w1')


# ---------------------------------------------------------------------------
# WorkoutRepository update & delete logic
# ---------------------------------------------------------------------------

@pytest.mark.fast
def test_workout_repository_update_and_delete():
    col = MagicMock()
    repo = WorkoutRepository(col)
    uid = str(ObjectId())
    wid = str(ObjectId())

    # Invalid workout ObjectId returns False without touching Mongo
    assert repo.update_for_user(uid, 'not-an-object-id', {'title': 'X'}) is False
    assert repo.delete_for_user(uid, 'not-an-object-id') is False
    col.update_one.assert_not_called()

    # Valid update sets embedded workout subfields
    col.update_one.return_value = MagicMock(matched_count=1)
    assert repo.update_for_user(uid, wid, {'title': 'Leg Day', 'ignored': 'nope'}) is True
    query, op = col.update_one.call_args.args
    assert query == {'_id': ObjectId(uid), f'workouts.{wid}': {'$exists': True}}
    assert op == {'$set': {f'workouts.{wid}.title': 'Leg Day'}}

    # Valid delete unsets embedded workout entry
    col.update_one.reset_mock()
    col.update_one.return_value = MagicMock(matched_count=1)
    assert repo.delete_for_user(uid, wid) is True
    query, op = col.update_one.call_args.args
    assert query == {'_id': ObjectId(uid), f'workouts.{wid}': {'$exists': True}}
    assert op == {'$unset': {f'workouts.{wid}': ''}}

    # Missing workout returns False
    col.update_one.return_value = MagicMock(matched_count=0)
    assert repo.delete_for_user(uid, wid) is False
