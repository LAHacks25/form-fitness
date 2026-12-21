# Form Fitness

[![Live Demo](https://img.shields.io/badge/Live_App-lahacks25.github.io%2Fform--fitness-B8E600?style=flat&labelColor=0B0B0C)](https://lahacks25.github.io/form-fitness/)

Real-time exercise form-coaching web app: live webcam pose estimation counts reps, grades joint geometry, draws a real-time skeleton overlay with coaching cues, logs workouts, tracks training analytics, and includes **Coach Blaze** — for **Pushups**, **Leg Raises**, **Shoulder Press**, and **Squats**.

## Live App

**[https://lahacks25.github.io/form-fitness/](https://lahacks25.github.io/form-fitness/)**

- Runs **on-device pose estimation (MediaPipe Pose Landmarker WebGL/WASM)** directly in the browser over HTTPS — zero server latency and camera frames stay local unless you switch to Server MoveNet mode.
- Click **"Try Instant Demo"** on the landing page to jump straight into webcam coaching with sample analytics, or create a local account stored in your browser.

## Highlights

- **4 Tracked Movements:** Pushups, Leg Raises, Shoulder Press, and Squats with resolution-independent joint-angle hysteresis rep counting, dynamic left/right side selection, live coaching cues, and optional Web Audio rep chimes.
- **Hands-Free Voice Coaching & Guided Multi-Set Rest Timers:** Optional Web Speech API voice cues (rate-limited form corrections + high-priority rep milestones) paired with guided presets (`Pushup Builder`, `Lower Body Strength`, `Core Burner`, `Full-Body Circuit`, or custom sets × reps), automatic rest countdowns (`+15s` / `Skip Rest`), and multi-set accumulation into 1-click Save Workout.
- **Video Upload Analysis:** Drop or pick any MP4, MOV, or WebM workout clip to run frame-by-frame MediaPipe pose analysis locally in your browser.
- **Persistent Form Replay Vault & Form Quality Trends:** Recorded and uploaded clips auto-save to a client-side IndexedDB vault (`form_fitness_replays_v1`, up to 10 clips) and replay with synced skeleton overlay, 0.25×–1.5× slow motion, color-coded GOOD/BAD timeline, clickable rep jumps, Copy Report, and a Profile Form Quality Trend chart + Saved Form Replays library.
- **Dual-Engine Pose Tracking:** Defaults to 30–60 FPS on-device MediaPipe WebGL, with an optional toggle to stream frames over WebSocket (`/api/pose`) to the Flask MoveNet backend when running full-stack.
- **Workout Logger, Weekly Goals & Data Portability:** Full CRUD (create, edit, persistent delete), inline Weekly Goal progress tracker (1–7 sessions/week), 1-click Quick Templates, RFC 4180 CSV export, versioned JSON backup/restore import, search, filters, sorting, and summary KPIs.
- **Profile & Analytics:** Training streaks, Recharts recent volume, exercise breakdown, Form Quality Trend area chart, saved form replays, personal bests, and editable display name.
- **Coach Blaze:** Persistent slide-out training assistant with quick-prompt chips, workout-log & weekly-goal context awareness, progressive overload targets, optional Gemini API key support, and an on-device coaching fallback.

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
# Frontend (Vitest — 138 tests)
cd frontend && npm test

# Backend (pytest — 64 unit tests)
cd backend && pytest
```
