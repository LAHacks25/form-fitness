# Form Fitness

Real-time AI exercise form-coaching web app: live webcam pose estimation counts reps, grades biomechanics, renders a glowing neon skeleton overlay with live coaching cues, logs workouts, tracks visual analytics, and includes **Coach Blaze AI** — for **Pushups**, **Leg Raises**, **Shoulder Press**, and **Squats**.

## Live App

**Try it online:** [https://lahacks25.github.io/form-fitness/](https://lahacks25.github.io/form-fitness/)

- Runs **on-device AI pose estimation (MediaPipe Pose Landmarker WebGL/WASM)** directly in your browser over HTTPS — zero server latency, private by default (camera frames never leave your device unless you switch to Server MoveNet mode).
- Click **"Try Instant Guest Demo"** on the landing page to launch straight into live webcam coaching with pre-seeded sample analytics, or create a local account persisted in your browser.

## Highlights

- **4 Tracked Exercises**: Pushups, Leg Raises, Shoulder Press, and Squats with resolution-independent joint-angle hysteresis rep counting, dynamic L/R side detection, real-time coaching cues, and optional Web Audio rep chimes.
- **Dual-Engine Pose Tracking**: Defaults to 30–60 FPS on-device MediaPipe WebGL AI, with an optional toggle to stream frames over WebSocket (`/api/pose`) to the Flask MoveNet backend when running full-stack.
- **Workout Logger**: Full CRUD (create, edit, persistent delete), search, exercise filtering, sorting, KPI summary strip, and responsive container-query table/cards.
- **Profile & Analytics**: Training streaks, Recharts recent volume & exercise breakdown charts, personal bests, and editable display name.
- **Coach Blaze AI**: Persistent slide-out AI coaching assistant with quick-prompt chips, workout-log context awareness, optional Gemini API key support, and an intelligent on-device coaching fallback.

## Running the full stack (Docker — macOS and Linux)

```bash
cp backend/.env.example backend/.env   # then fill in SECRET_KEY
docker compose up --build
# App available at http://localhost
```

**What to expect on first startup:** The backend service may take 60–90 seconds to reach healthy status on first build (TensorFlow and MoveNet weights are baked into the image during build — no runtime download).

**Apple Silicon (M1/M2/M3):** The backend service is pinned to `platform: linux/arm64` in `docker-compose.yml`. TensorFlow 2.19 ships an official `aarch64` wheel that runs natively without AVX emulation.

## Local Development Workflow

```bash
# Frontend only (uses on-device AI & local mode automatically if backend isn't running)
cd frontend
npm install
npm run dev
# App available at http://localhost:5173
```

For full-stack development with Flask + MongoDB:

```bash
# Terminal 1 — backend + mongo in Docker
docker compose up mongo backend

# Terminal 2 — frontend Vite dev server (proxies /api + WebSocket)
cd frontend
npm run dev
```

## Tests

```bash
# Frontend (Vitest)
cd frontend && npm test

# Backend (pytest)
cd backend && pytest
```
