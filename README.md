# form-fitness

Real-time exercise form-coaching web app: webcam pose estimation (MoveNet) counts
reps and grades form for pushups, leg raises, and shoulder presses.

## Quick start

```bash
cp backend/.env.example backend/.env   # then fill in SECRET_KEY
docker compose up --build
# App available at http://localhost
```

## Running the full stack (Docker — macOS and Linux)

As of Phase 5, the full stack — including live pose estimation — runs in Docker on macOS
via a single command:

```bash
docker compose up --build
# App available at http://localhost
```

The browser captures the webcam via the native `getUserMedia()` API and streams frames to
the backend over WebSocket. The backend never opens a camera device (`/dev/video*`). This
means Docker Desktop on macOS works without any special device passthrough.

**What to expect on first startup:** The backend service may take 60–90 seconds to reach
healthy status on first build (TensorFlow and MoveNet weights are baked into the image
during build — no runtime download).

**Apple Silicon (M1/M2/M3):** The backend service is pinned to `platform: linux/arm64` in
`docker-compose.yml`. TensorFlow 2.19 ships an official `aarch64` wheel that runs natively
without AVX emulation.

## Development workflow

For frontend-only iteration without rebuilding the backend Docker image:

```bash
# Terminal 1 — backend + mongo in Docker
docker compose up mongo backend

# Terminal 2 — frontend Vite dev server (hot reload)
cd frontend
npm run dev
# App available at http://localhost:5173
```
