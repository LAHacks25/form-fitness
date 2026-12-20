"""UserRepository — the only module that calls pymongo for the users collection."""
from bson.objectid import ObjectId

from ..models.user import User


class UserRepository:
    def __init__(self, collection):
        self._col = collection

    def find_by_email_raw(self, email: str):
        """Return the raw Mongo document (or None) — used during login to read the password hash."""
        return self._col.find_one({'email': email.strip().lower()})

    def find_by_email(self, email: str):
        doc = self._col.find_one({'email': email.strip().lower()})
        return User(doc) if doc else None

    def find_by_id(self, user_id: str):
        try:
            doc = self._col.find_one({'_id': ObjectId(user_id)})
            return User(doc) if doc else None
        except Exception:
            return None

    def create(self, data: dict) -> 'User':
        result = self._col.insert_one(data)
        data['_id'] = result.inserted_id
        return User(data)

    def update_profile(self, user_id: str, updates: dict) -> bool:
        if not updates:
            return False
        try:
            result = self._col.update_one(
                {'_id': ObjectId(user_id)},
                {'$set': updates},
            )
            return result.matched_count > 0
        except Exception:
            return False
