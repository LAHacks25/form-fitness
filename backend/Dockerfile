# syntax=docker/dockerfile:1
# backend/Dockerfile — multi-stage: builder bakes model + installs deps; runtime is lean

# ─── Stage 1: builder — pip install + MoveNet model bake ──────────────────
FROM python:3.10-slim-bookworm AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TFHUB_CACHE_DIR=/app/models \
    PATH="/app/venv/bin:$PATH"

WORKDIR /app

# System libraries for the TF/OpenCV pip wheels. These are runtime shared
# libs (cv2 links libGL/libglib at import); the -dev variants don't exist on
# bookworm (libgl1-dev is not a package) and aren't needed — the wheels are
# prebuilt. Use the same runtime package names as the final stage.
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
  && rm -rf /var/lib/apt/lists/*

# Create virtualenv — copying venv between stages is cleaner than --target
RUN python -m venv /app/venv

# Copy requirements FIRST — pip layer is cached until requirements.txt changes
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Bake MoveNet SavedModel into the image at build time.
# TFHUB_CACHE_DIR is set above. hub.load() writes the SavedModel to
# /app/models/<hash_or_name>/. At runtime, hub.load(same_url) finds the
# cached model and loads it without a network call.
# This RUN step requires outbound HTTPS to tfhub.dev during docker build.
RUN python -c "\
import os; \
os.environ['TFHUB_CACHE_DIR'] = '/app/models'; \
import tensorflow_hub as hub; \
hub.load('https://tfhub.dev/google/movenet/singlepose/lightning/4'); \
print('MoveNet bake complete'); \
print('Baked files:', os.listdir('/app/models/'))"

# ─── Stage 2: runtime ─────────────────────────────────────────────────────
FROM python:3.10-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TFHUB_CACHE_DIR=/app/models \
    PATH="/app/venv/bin:$PATH"

WORKDIR /app

# Runtime system libraries only (no -dev packages, no build tools)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    libsm6 \
    libxext6 \
    libxrender1 \
  && rm -rf /var/lib/apt/lists/*

# Copy virtualenv from builder (carries all pip packages)
COPY --from=builder /app/venv /app/venv

# Copy baked MoveNet model from builder
COPY --from=builder /app/models /app/models

# Copy application source LAST (code changes don't invalidate pip cache)
COPY . .

# Non-root user for security
RUN adduser --disabled-password --no-create-home appuser && \
    chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

# Healthcheck uses Python (always available in image); curl may not be installed
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/ping')" || exit 1

CMD ["gunicorn", "--config", "gunicorn.conf.py", "wsgi:app"]
