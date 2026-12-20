"""WorkoutService — thin wrapper around WorkoutRepository. ZERO Flask imports."""
from ..repositories.workout_repository import WorkoutRepository


class WorkoutService:
    def __init__(self, repo: WorkoutRepository):
        self._repo = repo

    def list_for_user(self, user_id: str) -> list:
        return self._repo.list_by_user(user_id)

    def save_for_user(self, user_id: str, payload: dict) -> str:
        return self._repo.insert_for_user(user_id, payload)

    def update_for_user(self, user_id: str, workout_id: str, payload: dict) -> bool:
        return self._repo.update_for_user(user_id, workout_id, payload)

    def delete_for_user(self, user_id: str, workout_id: str) -> bool:
        return self._repo.delete_for_user(user_id, workout_id)
