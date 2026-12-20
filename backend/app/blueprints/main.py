"""Main blueprint — /api/ping health check and /api/chat Coach Blaze endpoint."""
import json
import os
import urllib.error
import urllib.request

from flask import Blueprint, jsonify, request
from flask_login import login_required


main_bp = Blueprint('main', __name__)

_COACH_SYSTEM_PROMPT = (
    "You are Coach Blaze, an energetic, concise AI fitness and exercise-form coach "
    "for Form Fitness. Give practical, safe, actionable form cues and training advice "
    "for exercises like pushups, squats, shoulder presses, and leg raises. Keep replies "
    "clear, encouraging, and structured."
)


def _coach_blaze_fallback(message: str) -> str:
    lower = message.lower()
    if 'pushup' in lower or 'push-up' in lower or 'push up' in lower:
        return (
            "Pushup Form Checklist:\n"
            "1. Keep a straight plank line from shoulders through hips to ankles — squeeze glutes and core.\n"
            "2. Lower with control until your elbows reach ~90° (tucked ~45° from your torso, not flared).\n"
            "3. Press evenly through the floor to full elbow lockout without letting your hips sag."
        )
    if 'squat' in lower:
        return (
            "Squat Form Checklist:\n"
            "1. Brace your core, keep your chest proud, and sit your hips back and down.\n"
            "2. Aim for thighs at least parallel to the floor (knee angle <= 100°) while knees track over toes.\n"
            "3. Drive up through mid-foot and heels while keeping your torso upright."
        )
    if 'shoulder' in lower or 'press' in lower or 'overhead' in lower:
        return (
            "Shoulder Press Form Checklist:\n"
            "1. Start racked near shoulder height with elbows around 90° and ribs tucked down.\n"
            "2. Press straight overhead until wrists stack directly above shoulders at full lockout.\n"
            "3. Lower smoothly back to shoulder level without arching your lower back."
        )
    if 'leg raise' in lower or 'legraise' in lower or 'abs' in lower or 'core' in lower:
        return (
            "Leg Raise Form Checklist:\n"
            "1. Press your lower back gently into the mat and brace your abs before lifting.\n"
            "2. Keep your knees straight (avoid bending past ~145°) as you raise legs toward 90°.\n"
            "3. Lower slowly with control to keep tension on your core — avoid swinging."
        )
    if 'routine' in lower or 'workout' in lower or 'plan' in lower:
        return (
            "Quick 15-Minute Form Fitness Circuit (3 rounds, 60s rest between rounds):\n"
            "- Pushups: 10–15 controlled reps (focus on hip alignment & 90° depth)\n"
            "- Squats: 15 reps (hit parallel with upright chest)\n"
            "- Shoulder Press: 12 reps (full overhead lockout)\n"
            "- Leg Raises: 12 reps (straight legs, slow eccentric descent)"
        )
    return (
        "Coach Blaze here! Focus on clean, controlled reps over speed: maintain a braced core, "
        "hit full range of motion on every rep, and prioritize steady breathing (inhale on the way down, "
        "exhale as you press or drive up). Ask me for form cues on pushups, squats, shoulder presses, "
        "leg raises, or a custom workout plan!"
    )


def _call_gemini(api_key: str, message: str, history: list) -> str:
    contents = []
    for item in history[-10:]:
        if not isinstance(item, dict):
            continue
        role = 'model' if item.get('role') in ('model', 'assistant') else 'user'
        text = item.get('text') or item.get('content') or ''
        if isinstance(text, str) and text.strip():
            contents.append({'role': role, 'parts': [{'text': text.strip()}]})
    contents.append({'role': 'user', 'parts': [{'text': message}]})

    payload = {
        'system_instruction': {'parts': [{'text': _COACH_SYSTEM_PROMPT}]},
        'contents': contents,
    }
    url = (
        'https://generativelanguage.googleapis.com/v1beta/models/'
        f'gemini-2.0-flash:generateContent?key={api_key}'
    )
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json'},
        method='POST',
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode('utf-8'))

    candidates = data.get('candidates') or []
    if not candidates:
        raise ValueError('Empty Gemini response')
    parts = (candidates[0].get('content') or {}).get('parts') or []
    reply = ''.join(p.get('text', '') for p in parts if isinstance(p, dict)).strip()
    if not reply:
        raise ValueError('Empty Gemini text')
    return reply


@main_bp.get('/api/ping')
def ping():
    return jsonify({'message': 'pong from Flask!'})


@main_bp.post('/api/chat')
@login_required
def chat():
    data = request.get_json(force=True) or {}
    message = data.get('message') or data.get('prompt') or ''
    if not isinstance(message, str) or not message.strip():
        return jsonify({'error': 'Message is required'}), 400

    cleaned = message.strip()
    if len(cleaned) > 2000:
        return jsonify({'error': 'Message must be at most 2000 characters'}), 400

    history = data.get('history') if isinstance(data.get('history'), list) else []
    api_key = (os.getenv('GEMINI_API_KEY') or '').strip()

    if api_key:
        try:
            reply = _call_gemini(api_key, cleaned, history)
            return jsonify({'reply': reply, 'provider': 'gemini'}), 200
        except (urllib.error.URLError, TimeoutError, ValueError, KeyError):
            pass

    return jsonify({'reply': _coach_blaze_fallback(cleaned), 'provider': 'coach_blaze'}), 200
