from flask import Blueprint, jsonify, request, current_app
from flask_login import login_required, current_user
from bson.objectid import ObjectId


main = Blueprint('main', __name__)


@main.route('/api/ping', methods=['GET'])
def ping():
    return jsonify({'message': 'pong from Flask!'})


@main.route('/api/mongowrite', methods=['POST'])
@login_required
def mongowrite():
    data = request.get_json()

    workout_id = ObjectId()

    workout = {
        '_id': workout_id,
        'title': data.get('title'),
        'date': data.get('date'),
        'exercises': data.get('exercises', []),
    }
    users = current_app.mongo_client['FormFitness']['users']
    users.update_one(
        {'_id': ObjectId(current_user.id)},
        {'$set': {f'workouts.{workout_id}': workout}}
    )

    return jsonify({'inserted_id': str(workout_id)}), 201


@main.route('/api/mongoget', methods=['GET'])
@login_required
def mongoget():
    users = current_app.mongo_client['FormFitness']['users']
    user_doc = users.find_one(
        {'_id': ObjectId(current_user.id)},
        {'workouts': 1}
    )
    workouts_map = user_doc.get('workouts', {})
    workouts = []
    for _id, wk in workouts_map.items():
        workouts.append({
            'id': str(wk['_id']),
            'title': wk['title'],
            'date': wk['date'],
            'exercises': wk.get('exercises', []),
        })
    return jsonify(workouts=workouts), 200
