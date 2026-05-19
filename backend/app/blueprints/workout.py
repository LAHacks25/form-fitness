"""Workout blueprint — list + create logged workouts. Delegates to WorkoutService."""
from flask import Blueprint, current_app, jsonify, request
from flask_login import current_user, login_required

from ..schemas.workout import WorkoutCreateRequest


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
