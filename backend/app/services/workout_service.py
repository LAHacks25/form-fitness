"""WorkoutService — thin wrapper around WorkoutRepository. ZERO Flask imports."""
from ..repositories.workout_repository import WorkoutRepository


class WorkoutService:
    def __init__(self, repo: WorkoutRepository):
        self._repo = repo

    def list_for_user(self, user_id: str) -> list:
        return self._repo.list_by_user(user_id)

    def save_for_user(self, user_id: str, payload: dict) -> str:
        return self._repo.insert_for_user(user_id, payload)
