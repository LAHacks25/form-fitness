"""Main blueprint — only /api/ping (health check)."""
from flask import Blueprint, jsonify


main_bp = Blueprint('main', __name__)


@main_bp.get('/api/ping')
def ping():
    return jsonify({'message': 'pong from Flask!'})
