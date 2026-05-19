"""
Camera blueprint — MJPEG video feed + SSE exercise data stream + session lifecycle.

Handlers are intentionally thin (<15 lines each) — they only orchestrate
`current_app.camera_service`. All OpenCV/MoveNet work happens inside the
CameraWorker background thread (see app/services/camera_service.py).
"""
import json
import time

from flask import Blueprint, Response, current_app, jsonify, request, stream_with_context


camera_bp = Blueprint('camera', __name__)


def _session_id():
    # Phase 2 (SEC-07) replaces this with str(current_user.id) once
    # @login_required gates the streaming endpoints.
    return 'default'


def _mjpeg_generator(camera_service, session_id):
    while True:
        frame = camera_service.get_frame(session_id)
        if frame is None:
            continue
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + frame + b'\r\n')


def _sse_generator(camera_service, session_id):
    while True:
        data = camera_service.get_latest_data(session_id)
        if data is not None:
            yield f"data: {json.dumps(data)}\n\n"
        else:
            yield f"data: {json.dumps({'error': 'Camera not active'})}\n\n"
        time.sleep(0.1)


@camera_bp.get('/api/video_feed')
def video_feed():
    gen = _mjpeg_generator(current_app.camera_service, _session_id())
    return Response(gen, mimetype='multipart/x-mixed-replace; boundary=frame')


@camera_bp.get('/api/stop_camera')
def stop_camera():
    current_app.camera_service.stop_session(_session_id())
    return jsonify({'message': 'Camera stopped'}), 200


@camera_bp.post('/api/send_string')
def send_string():
    data = request.get_json(silent=True) or {}
    message = data.get('message')
    if message not in current_app.exercise_map:
        return jsonify({'error': 'Invalid exercise'}), 400
    current_app.camera_service.start_session(
        _session_id(), message, current_app.perceiver, current_app.exercise_map,
    )
    return jsonify({'message': f"Received: {message}"}), 200


@camera_bp.get('/api/exercise_data_stream')
def exercise_data_stream():
    gen = _sse_generator(current_app.camera_service, _session_id())
    resp = Response(stream_with_context(gen), mimetype='text/event-stream')
    resp.headers['X-Accel-Buffering'] = 'no'
    resp.headers['Cache-Control'] = 'no-cache'
    return resp
