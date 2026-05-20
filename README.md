# form-fitness

Real-time exercise form-coaching web app: webcam pose estimation (MoveNet) counts
reps and grades form for pushups, leg raises, and shoulder presses.

## Quick start (Docker — Linux deployment target)

```bash
cp backend/.env.example backend/.env   # then fill in SECRET_KEY
docker compose up --build
# App available at http://localhost
```

## Docker and macOS — Camera Limitation

Docker Desktop on macOS cannot pass camera devices (`/dev/video*`) into
containers. This is a fundamental macOS + Docker Desktop architectural constraint,
not a bug in this project.

### What this means

The `docker compose up` command starts the full stack (backend + frontend + MongoDB)
and all non-camera features work: authentication, workout logging, the Gemini chatbot.

The **live pose estimation pipeline** (MJPEG video feed + rep counting) requires the
backend to run directly on the host machine with direct webcam access.

### Development workflow on macOS

**For non-camera features** (auth, workout log, chatbot):
```bash
docker compose up
# App available at http://localhost
```

**For the full pose estimation experience** (camera required):
```bash
# Terminal 1 — backend on host
cd backend
python run.py

# Terminal 2 — frontend on host
cd frontend
npm run dev
# App available at http://localhost:5173
```

### Linux deployment

On a Linux host with a connected webcam, the full Docker stack including camera
features works as expected. `docker compose up` is the one-command bring-up for
Linux deployment targets.
