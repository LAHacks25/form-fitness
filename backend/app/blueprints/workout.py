"""Workout blueprint — list, create, update, and delete logged workouts."""
from flask import Blueprint, current_app, jsonify, request
from flask_login import current_user, login_required

from ..schemas.workout import WorkoutCreateRequest, WorkoutUpdateRequest


workout_bp = Blueprint('workout', __name__)


@workout_bp.get('/api/mongoget')
@login_required
def list_workouts():
    workouts = current_app.workout_service.list_for_user(current_user.id)
    return jsonify(workouts=workouts), 200


@workout_bp.post('/api/mongowrite')
@login_required
def create_workout():
    body = WorkoutCreateRequest.model_validate(request.get_json(force=True) or {})
    inserted = current_app.workout_service.save_for_user(current_user.id, body.model_dump())
    return jsonify({'inserted_id': inserted}), 201


@workout_bp.put('/api/workouts/<workout_id>')
@login_required
def update_workout(workout_id):
    body = WorkoutUpdateRequest.model_validate(request.get_json(force=True) or {})
    updated = current_app.workout_service.update_for_user(
        current_user.id, workout_id, body.model_dump(exclude_none=True)
    )
    if not updated:
        return jsonify({'error': 'Workout not found'}), 404
    return jsonify({'message': 'Workout updated', 'id': workout_id}), 200


@workout_bp.delete('/api/workouts/<workout_id>')
@login_required
def delete_workout(workout_id):
    deleted = current_app.workout_service.delete_for_user(current_user.id, workout_id)
    if not deleted:
        return jsonify({'error': 'Workout not found'}), 404
    return jsonify({'message': 'Workout deleted', 'id': workout_id}), 200
