# Technology Stack

**Analysis Date:** 2026-05-19

## Languages

**Primary:**
- Python 3.10 - Backend API, pose estimation ML pipeline (`backend/`)
- TypeScript 5.7 - Frontend React application (`frontend/src/`)

**Secondary:**
- CSS - Component-level styling (`frontend/src/**/*.css`)

## Runtime

**Environment:**
- Python: Conda environment `lahax` (Python 3.10.16, defined in `backend/environment.yml`)
- Node.js: Required for frontend tooling (version not pinned; no `.nvmrc`)

**Package Manager:**
- Python: Conda (with pip extras) — lockfile: `backend/environment.yml`
- Node: npm — lockfile: `frontend/package-lock.json`

## Frameworks

**Core (Backend):**
- Flask 3.1.0 - HTTP API server (`backend/run.py`, `backend/app/__init__.py`)
- Flask-CORS 3.0.10 - Cross-origin request handling (`backend/app/__init__.py`)
- Flask-Login - Session-based authentication (`backend/app/__init__.py`, `backend/app/auth_routes.py`)
- Flask-Bcrypt - Password hashing (`backend/app/__init__.py`)

**Core (Frontend):**
- React 19.0 - UI component framework (`frontend/src/`)
- React Router DOM 7.5 - Client-side routing (`frontend/src/App.tsx`)

**ML / Computer Vision:**
- TensorFlow 2.19.0 - ML runtime (`backend/pose_estimation/Perceiver.py`)
- TensorFlow Hub 0.16.1 - Pre-trained model loading (`backend/pose_estimation/Perceiver.py`)
- OpenCV 4.10.0 (py-opencv) - Webcam capture, frame processing (`backend/camera.py`, `backend/pose_estimation/`)
- NumPy 1.26.4 - Numerical computations in pose estimation (`backend/pose_estimation/exercises/pushups.py`)
- Keras 3.6.0 - High-level ML API (included via environment, used by TF)

**Build/Dev (Frontend):**
- Vite 6.3.1 - Dev server and production bundler (`frontend/vite.config.ts`)
- `@vitejs/plugin-react` 4.3.4 - React/JSX transform for Vite

**Testing:**
- Not detected — no test framework configured in either backend or frontend

## Key Dependencies

**Critical:**
- `pymongo` (pip) - MongoDB client driver (`backend/app/__init__.py`)
- `python-dotenv` (pip) - Loads `.env` into Flask config (`backend/config.py`)
- `certifi` - TLS CA bundle for MongoDB Atlas TLS connection (`backend/app/__init__.py`)
- `tensorflow-hub==0.16.1` - Loads MoveNet pose model from TF Hub (`backend/pose_estimation/Perceiver.py`)
- `@auth0/auth0-react ^2.3.0` - Auth0 SDK; wrapped around the app in `frontend/src/main.tsx` (provisioned but not used in active auth flow — custom email/password auth is used instead)
- `react-icons ^5.5.0` - Icon set used in workout logger UI (`frontend/src/pages/workoutlogger/workoutlogger.tsx`)
- `uuid ^11.1.0` - UUID generation for client-side workout IDs (`frontend/src/pages/workoutlogger/workoutlogger.tsx`)

**Infrastructure:**
- `grpcio 1.62.2` - gRPC transport used internally by TensorFlow
- `h5py 3.12.1` - HDF5 model file I/O for TensorFlow
- `ffmpeg 4.2.2` - Video codec support (conda-forge, used by OpenCV)

## Configuration

**Environment:**
- Backend reads from `.env` via `python-dotenv` (`backend/config.py`)
- Required env vars: `SECRET_KEY`, `MONGO_URI`
- Frontend reads Vite env vars (`VITE_*` prefix) at build time
- Required frontend env var: `VITE_GEMINI_API_URL` (used by `frontend/src/components/ChatBot.tsx`)
- `.env` file present at `frontend/.env` (contents not read)

**Build:**
- `frontend/vite.config.ts` - Vite build config; defines dev proxy (`/api` → `http://127.0.0.1:5000`)
- `frontend/tsconfig.json`, `frontend/tsconfig.app.json`, `frontend/tsconfig.node.json` - TypeScript compiler config
- `frontend/eslint.config.js` - ESLint flat config with TypeScript-ESLint and React hooks rules

## Platform Requirements

**Development:**
- Conda environment: `conda env create -f backend/environment.yml`
- Backend runs on port 5000: `python backend/run.py`
- Frontend dev server runs on port 5173: `npm run dev` inside `frontend/`
- Webcam access required for pose estimation (OpenCV `VideoCapture(0)`)

**Production:**
- No deployment configuration detected (no Dockerfile, no CI/CD config, no cloud config files)
- Backend intended to run as Flask dev server (`debug=True` in `backend/run.py`)

---

*Stack analysis: 2026-05-19*
