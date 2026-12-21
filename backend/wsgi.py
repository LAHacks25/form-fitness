# backend/wsgi.py — gunicorn entrypoint
# Do NOT use run.py as the gunicorn target; run.py starts a second Werkzeug
# dev server inside gunicorn. wsgi.py is the clean entrypoint (gunicorn wsgi:app).
from app import create_app

app = create_app()

