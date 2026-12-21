# Form Fitness

[![Live Demo](https://img.shields.io/badge/Live_App-lahacks25.github.io%2Fform--fitness-B8E600?style=flat&labelColor=0B0B0C)](https://lahacks25.github.io/form-fitness/)

Real-time exercise form-coaching web app: live webcam pose estimation counts reps, grades joint geometry, draws a real-time skeleton overlay with coaching cues, logs workouts, tracks training analytics, and includes **Coach Blaze** — for **Pushups**, **Leg Raises**, **Shoulder Press**, and **Squats**.

## Live App

**[https://lahacks25.github.io/form-fitness/](https://lahacks25.github.io/form-fitness/)**

- Runs **on-device pose estimation (MediaPipe Pose Landmarker WebGL/WASM)** directly in the browser over HTTPS — zero server latency and camera frames stay local unless you switch to Server MoveNet mode.
- Click **"Try Instant Demo"** on the landing page to jump straight into webcam coaching with sample analytics, or create a local account stored in your browser.

## Highlights

- **4 Tracked Movements:** Pushups, Leg Raises, Shoulder Press, and Squats with resolution-independent joint-angle hysteresis rep counting, dynamic left/right side selection, live coaching cues, and optional Web Audio rep chimes.
- **Video Upload Analysis:** Drop or pick any MP4, MOV, or WebM workout clip to run frame-by-frame MediaPipe pose analysis locally in your browser.
- **Workout Recording & Form Replay:** Record live webcam sets or inspect uploaded videos in the interactive Form Replay player — toggleable synced skeleton overlay, 0.25×–1.5× slow motion, color-coded GOOD/BAD form timeline, clickable rep jumps, form score summary, download, and 1-click Save to Workout Log.
- **Dual-Engine Pose Tracking:** Defaults to 30–60 FPS on-device MediaPipe WebGL, with an optional toggle to stream frames over WebSocket (`/api/pose`) to the Flask MoveNet backend when running full-stack.
- **Workout Logger:** Full CRUD (create, edit, persistent delete), search, exercise filters, sorting, summary KPIs, and a responsive container-query table.
- **Profile & Analytics:** Training streaks, Recharts recent volume and exercise breakdown charts, personal bests, and editable display name.
- **Coach Blaze:** Persistent slide-out training assistant with quick-prompt chips, workout-log context awareness, optional Gemini API key support, and an on-device coaching fallback.

## Local Development

```bash
# Frontend only (automatically uses on-device AI & local storage if backend isn't running)
cd frontend
npm install
npm run dev
# App available at http://localhost:5173
```

## Full Stack (Docker — macOS & Linux)

```bash
cp backend/.env.example backend/.env   # fill in SECRET_KEY
docker compose up --build
# App available at http://localhost
```

For frontend-only iteration against the Docker backend:

```bash
# Terminal 1 — backend + mongo
docker compose up mongo backend

# Terminal 2 — Vite dev server (proxies /api + WebSocket)
cd frontend && npm run dev
```

## Tests

```bash
# Frontend (Vitest — 72 tests)
cd frontend && npm test

# Backend (pytest — 64 unit tests)
cd backend && pytest
```
