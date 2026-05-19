"""WorkoutRepository — bridges the embedded-map workout storage shape from the
hackathon era. Each user document has a `workouts: { <oid>: <workout> }` map.
"""
from bson.objectid import ObjectId


class WorkoutRepository:
    def __init__(self, collection):
        self._col = collection

    def list_by_user(self, user_id: str) -> list:
        doc = self._col.find_one({'_id': ObjectId(user_id)}, {'workouts': 1}) or {}
        out = []
        for _id, w in (doc.get('workouts') or {}).items():
            out.append({
                'id': str(w['_id']),
                'title': w['title'],
                'date': w['date'],
                'exercises': w.get('exercises', []),
            })
        return out

    def insert_for_user(self, user_id: str, payload: dict) -> str:
        workout_id = ObjectId()
        self._col.update_one(
            {'_id': ObjectId(user_id)},
            {'$set': {f'workouts.{workout_id}': {'_id': workout_id, **payload}}},
        )
        return str(workout_id)
