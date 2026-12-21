"""WorkoutRepository — bridges the embedded-map workout storage shape from the
hackathon era. Each user document has a `workouts: { <oid>: <workout> }` map.
"""
from bson.objectid import ObjectId


ALLOWED_WORKOUT_FIELDS = ('title', 'date', 'exercises')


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

    def update_for_user(self, user_id: str, workout_id: str, updates: dict) -> bool:
        if not ObjectId.is_valid(workout_id):
            return False
        field_updates = {
            f'workouts.{workout_id}.{key}': updates[key]
            for key in ALLOWED_WORKOUT_FIELDS
            if key in updates and updates[key] is not None
        }
        query = {
            '_id': ObjectId(user_id),
            f'workouts.{workout_id}': {'$exists': True},
        }
        if not field_updates:
            return self._col.find_one(query, {'_id': 1}) is not None
        result = self._col.update_one(query, {'$set': field_updates})
        return result.matched_count > 0

    def delete_for_user(self, user_id: str, workout_id: str) -> bool:
        if not ObjectId.is_valid(workout_id):
            return False
        result = self._col.update_one(
            {'_id': ObjectId(user_id), f'workouts.{workout_id}': {'$exists': True}},
            {'$unset': {f'workouts.{workout_id}': ''}},
        )
        return result.matched_count > 0
