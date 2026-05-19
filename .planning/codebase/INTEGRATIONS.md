# External Integrations

**Analysis Date:** 2026-05-19

## APIs & External Services

**AI / LLM:**
- Google Gemini API - Powers the "Coach Blaze" fitness chatbot
  - SDK/Client: Direct `fetch()` call to Gemini REST endpoint
  - Auth: `VITE_GEMINI_API_URL` (frontend env var; includes API key in URL)
  - Implementation: `frontend/src/components/ChatBot.tsx`
  - Request format: `{ contents: [...], generationConfig: { temperature: 0.7 } }`

**ML Model Hub:**
- TensorFlow Hub (tfhub.dev) - Hosts the MoveNet pose estimation model
  - Model URL: `https://tfhub.dev/google/movenet/singlepose/lightning/4`
  - Client: `tensorflow_hub` Python package
  - Auth: None (public model)
  - Implementation: `backend/pose_estimation/Perceiver.py`
  - Note: Model is downloaded at runtime on first instantiation of `Perciever`

## Data Storage

**Databases:**
- MongoDB Atlas - Primary database for user accounts and workout logs
  - Connection: `MONGO_URI` environment variable (backend `.env`)
  - Client: `pymongo` (`MongoClient`) with TLS enabled via `certifi`
  - Implementation: `backend/app/__init__.py`
  - Database name: `FormFitness`
  - Collections:
    - `users` — stores email, hashed password, and embedded `workouts` map
  - Index: unique index on `users.email`
  - Workout data is embedded as a map keyed by `ObjectId` string under each user document

**File Storage:**
- Local filesystem only — no cloud file storage detected

**Caching:**
- None — no Redis, Memcached, or in-memory cache layer detected

## Authentication & Identity

**Custom Email/Password Auth (Active):**
- Implementation: `backend/app/auth_routes.py` (Flask Blueprint at `/api/auth`)
- Mechanism: Flask-Login session cookies + Flask-Bcrypt password hashing
- Endpoints:
  - `POST /api/auth/register` — create account, auto-login
  - `POST /api/auth/login` — email/password login
  - `GET /api/auth/logout` — session logout
  - `GET /api/auth/profile` — get current user profile (login required)
  - `PUT /api/auth/update_profile` — update username (login required)
  - `GET /api/auth/check_auth` — check session state
- Session: Flask server-side sessions; CORS configured with `supports_credentials=True`
- Password hashing: `bcrypt.generate_password_hash` / `bcrypt.check_password_hash`
- User model: `backend/app/user_model.py` (implements `flask_login.UserMixin`)

**Auth0 (Provisioned but Not Active):**
- SDK: `@auth0/auth0-react ^2.3.0`
- Provider wraps the entire app in `frontend/src/main.tsx`
- Configured domain: `dev-ggn0ietjt3kd77u5.us.auth0.com`
- Client ID: `5c3ZCQrruAcSIhbHxUs5EUxSAn5FEMsF`
- No `useAuth0` hooks are invoked in any component other than `main.tsx` — Auth0 is not integrated into the active auth flow

## Monitoring & Observability

**Error Tracking:**
- None — no Sentry, Datadog, or similar service configured

**Logs:**
- Flask standard logger used for info-level messages (`current_app.logger.info`) in `backend/app/routes.py`
- `print()` statements used for MongoDB connection status in `backend/app/__init__.py`
- No structured logging or log aggregation

## CI/CD & Deployment

**Hosting:**
- Not configured — no Heroku, Vercel, Render, Railway, AWS, or GCP config detected

**CI Pipeline:**
- None — no `.github/workflows/`, `.gitlab-ci.yml`, or equivalent

## Environment Configuration

**Required backend env vars (loaded from `backend/.env` via `python-dotenv`):**
- `SECRET_KEY` — Flask session signing secret
- `MONGO_URI` — MongoDB Atlas connection string (includes credentials)

**Required frontend env vars (Vite `VITE_*` prefix, loaded from `frontend/.env`):**
- `VITE_GEMINI_API_URL` — Full Gemini API endpoint URL (used in `frontend/src/components/ChatBot.tsx`)

**Secrets location:**
- Backend: `backend/.env` (not committed — must be created manually)
- Frontend: `frontend/.env` (file exists on disk; contents not read)

## Webhooks & Callbacks

**Incoming:**
- None detected

**Outgoing:**
- Server-Sent Events (SSE) stream at `GET /api/pushup_data_stream` — pushes live rep count and grade from the camera to the frontend
  - Implementation: `backend/app/routes.py`
  - Consumed by: `frontend/src/components/DashBoxes.tsx` (inferred from dashboard integration)
- Multipart MJPEG video stream at `GET /api/video_feed` — streams annotated webcam frames as JPEG
  - Implementation: `backend/app/routes.py`
  - Consumed by: `frontend/src/components/VideoFile.tsx` (via `<img src="/api/video_feed">`)

---

*Integration audit: 2026-05-19*
