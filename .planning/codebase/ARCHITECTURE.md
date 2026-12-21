<!-- refreshed: 2026-05-19 -->
# Architecture

**Analysis Date:** 2026-05-19

## System Overview

```text
┌─────────────────────────────────────────────────────────────────────┐
│                        Browser (React SPA)                           │
│  `frontend/src/`                                                     │
│                                                                      │
│  Pages: Home | Dashboard | Login | Signup | Profile | WorkoutLogger │
│  Components: NavBar | DashBoxes | Data | VideoFile | ChatBot         │
└───────┬──────────────────────────┬──────────────────────────────────┘
        │  HTTP fetch (proxied)     │  SSE /api/pushup_data_stream
        │  /api/*                   │  MJPEG /api/video_feed
        ▼                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     Flask Backend  `backend/`                        │
│                                                                      │
│  app/__init__.py  (factory)                                          │
│  app/routes.py    (main blueprint)  /api/*                           │
│  app/auth_routes.py (auth blueprint) /api/auth/*                     │
│  app/user_model.py  (User domain model)                              │
│  camera.py         (Camera orchestrator)                             │
└───────┬───────────────────────────────────────────────────────────  ┘
        │                                          │
        ▼                                          ▼
┌──────────────────────────┐         ┌────────────────────────────────┐
│  pose_estimation/        │         │  External Services             │
│  Perceiver (TF/MoveNet)  │         │  MongoDB Atlas  (users/        │
│  exercises/              │         │    workouts)                   │
│    Exercise (base)       │         │  Gemini API     (chatbot)      │
│    Pushups               │         │  Auth0          (installed but │
│    LegRaise              │         │    unused in active flows)     │
│    ShoulderPress         │         └────────────────────────────────┘
│  utils/angle.py          │
│  utils/drawer.py         │
└──────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| Flask App Factory | Creates app, registers blueprints, wires MongoDB + LoginManager | `backend/app/__init__.py` |
| Main Blueprint | Camera control, video streaming, MJPEG feed, SSE data, workout CRUD | `backend/app/routes.py` |
| Auth Blueprint | Register, login, logout, profile, check_auth | `backend/app/auth_routes.py` |
| User Model | UserMixin wrapper around MongoDB user document | `backend/app/user_model.py` |
| Camera | Orchestrates OpenCV capture + exercise processor per frame | `backend/camera.py` |
| Perciever | Loads Google MoveNet via TensorFlow Hub, runs pose detection, returns keypoints | `backend/pose_estimation/Perceiver.py` |
| Exercise (base) | Abstract interface: process(), verify(), grade(), update_reps() | `backend/pose_estimation/exercises/Exercise.py` |
| Pushups | Concrete exercise: body-angle grading + shoulder-wrist distance rep counting | `backend/pose_estimation/exercises/pushups.py` |
| LegRaise | Concrete exercise: dual-angle composite grade + knee-height rep counting | `backend/pose_estimation/exercises/legraise.py` |
| ShoulderPress | Concrete exercise: similar pattern to Pushups for overhead press | `backend/pose_estimation/exercises/shoulderpress.py` |
| angle() util | Computes 3-point joint angle in degrees using dot-product | `backend/pose_estimation/utils/angle.py` |
| draw() util | Overlays keypoint circles on a frame (debug helper) | `backend/pose_estimation/utils/drawer.py` |
| Config | Loads SECRET_KEY and MONGO_URI from .env via python-dotenv | `backend/config.py` |
| React App | Client-side router wrapping all pages | `frontend/src/App.tsx` |
| NavBar | Persistent top navigation, polls /api/auth/check_auth for auth state | `frontend/src/components/Navbar.tsx` |
| DashBoxes | Manages recording state, renders VideoFile + Data side-by-side | `frontend/src/components/DashBoxes.tsx` |
| VideoFile | Renders MJPEG img tag pointing to /api/video_feed | `frontend/src/components/VideoFile.tsx` |
| Data | Opens EventSource to /api/pushup_data_stream, displays reps/grade/ratio | `frontend/src/components/Data.tsx` |
| ChatBot | Embeds Coach Blaze AI persona, calls Gemini API directly from browser | `frontend/src/components/ChatBot.tsx` |
| AuthForm | Shared form for login and signup, posts to /api/auth routes | `frontend/src/components/AuthForm.tsx` |
| WorkoutLogger | CRUD UI for workouts, fetches/saves to /api/mongoget and /api/mongowrite | `frontend/src/pages/workoutlogger/workoutlogger.tsx` |

## Pattern Overview

**Overall:** Client-Server SPA with ML inference pipeline

**Key Characteristics:**
- React (Vite/TypeScript) SPA proxies all `/api/*` calls to Flask backend via Vite dev proxy (`frontend/vite.config.ts`)
- Flask uses Application Factory pattern (`create_app()`) with Blueprint separation for auth and main routes
- Real-time video and data delivered via MJPEG multipart response and Server-Sent Events (SSE) respectively — no WebSocket
- Pose estimation follows a Template Method pattern: `Exercise` base class defines the interface; subclasses implement `verify()`, `grade()`, and `update_reps()`
- Authentication is session-cookie based (Flask-Login + Bcrypt); Auth0 SDK is installed but only wraps the app root without being wired into route guards

## Layers

**Presentation Layer:**
- Purpose: UI rendering, user interaction, navigation
- Location: `frontend/src/`
- Contains: React pages, reusable components, CSS modules co-located with each component
- Depends on: Backend API (via proxied fetch), Gemini API (direct browser call)
- Used by: End users

**API Layer:**
- Purpose: HTTP interface, request validation, response serialization
- Location: `backend/app/routes.py`, `backend/app/auth_routes.py`
- Contains: Flask blueprints with route handlers
- Depends on: Camera orchestrator, MongoDB (via `current_app.mongo_client`), Flask-Login session
- Used by: Frontend SPA

**Orchestration Layer:**
- Purpose: Manages the camera lifecycle and per-frame exercise processing loop
- Location: `backend/camera.py`
- Contains: `Camera` class — iterates OpenCV frames, delegates to `Exercise.process()`
- Depends on: `Perciever`, concrete `Exercise` subclasses
- Used by: `routes.py` global `cam` variable

**ML Inference Layer:**
- Purpose: Pose detection using pretrained MoveNet model
- Location: `backend/pose_estimation/Perceiver.py`
- Contains: `Perciever` class wrapping TensorFlow Hub model
- Depends on: TensorFlow, TensorFlow Hub, OpenCV, NumPy
- Used by: `Exercise` subclasses via `self.perceiver`

**Exercise Logic Layer:**
- Purpose: Exercise-specific biomechanical analysis, rep counting, form grading
- Location: `backend/pose_estimation/exercises/`
- Contains: `Exercise` base + `Pushups`, `LegRaise`, `ShoulderPress`
- Depends on: `Perciever`, `angle()` utility
- Used by: `Camera`

**Domain Model Layer:**
- Purpose: User identity for Flask-Login
- Location: `backend/app/user_model.py`
- Contains: `User(UserMixin)` with MongoDB lookup helpers
- Depends on: `pymongo`, `bson`
- Used by: Auth routes, LoginManager user_loader

**Data Layer:**
- Purpose: Persistent storage of users and workouts
- Location: MongoDB Atlas — accessed via `current_app.mongo_client`
- Contains: `FormFitness` database with `users` collection; workouts embedded as a map keyed by ObjectId string inside each user document
- Depends on: `pymongo`, `certifi` (TLS)
- Used by: Auth routes, main routes

## Data Flow

### Real-Time Exercise Session

1. User selects exercise on Dashboard (`frontend/src/pages/dashboard.tsx`) — POST `/api/send_string` sets global `exercise` variable in `routes.py`
2. User clicks "Start Recording" — `DashBoxes` renders `VideoFile` component which opens an `<img>` src pointing to `/api/video_feed`
3. Flask `video_feed()` instantiates `Camera(0, exercise)` on first request (`backend/app/routes.py:33`)
4. `Camera.__next__()` reads a frame from OpenCV, calls `self.my_exercise.process(frame)` (`backend/camera.py:29`)
5. `Exercise.process()` calls `self.perceiver.detect(frame)` to run MoveNet inference (`backend/pose_estimation/Perceiver.py:12`), then `verify()`, `grade()`, `update_reps()`
6. Annotated frame returned as MJPEG stream to `<img>` element
7. Simultaneously `Data` component opens `EventSource("/api/pushup_data_stream")` — Flask SSE endpoint polls `cam.latest_data` every second and pushes JSON (`backend/app/routes.py:92-101`)
8. `Data` component updates rep count and grade display in real time

### Authentication Flow

1. User submits login form in `AuthForm` — POST `/api/auth/login` (`backend/app/auth_routes.py:49`)
2. Flask-Login `login_user(user)` sets session cookie
3. Subsequent requests include cookie; `@login_required` routes use `current_user` from Flask-Login
4. `NavBar` and `Home` poll `/api/auth/check_auth` on mount to conditionally show auth-gated links

### Workout Persistence Flow

1. `WorkoutLogger` on mount fetches GET `/api/mongoget` to load existing workouts (`frontend/src/pages/workoutlogger/workoutlogger.tsx:54`)
2. User creates new workout and submits modal form — POST `/api/mongowrite` with `{title, date, exercises}` payload
3. Flask embeds workout as `workouts.<ObjectId>` key inside the user document via `$set` (`backend/app/routes.py:62`)

### AI Chatbot Flow

1. User sends message via `ChatForm` — `ChatBot.generateBotResponse()` called
2. ChatBot directly calls Gemini API URL from `import.meta.env.VITE_GEMINI_API_URL` (browser-side, no backend proxy)
3. Response rendered as Coach Blaze AI message in chat history

**State Management:**
- No global state library (no Redux, Zustand, Context). Each page/component manages its own state with `useState` and `useEffect`.
- Backend session state held in Flask-Login server-side session (cookie-based).
- Global mutable state in `routes.py`: `cam` (Camera instance) and `exercise` (string) are module-level variables — not thread-safe.

## Key Abstractions

**Exercise (Template Method):**
- Purpose: Defines the pose-analysis contract for any exercise type
- Examples: `backend/pose_estimation/exercises/pushups.py`, `backend/pose_estimation/exercises/legraise.py`, `backend/pose_estimation/exercises/shoulderpress.py`
- Pattern: Subclasses must implement `verify()` (side detection + confidence check), `grade()` (angle computation), and `update_reps()` (rep transition logic using a `down` boolean state)

**Perciever (ML Adapter):**
- Purpose: Isolates all TensorFlow and MoveNet details behind a two-method API: `detect(frame)` and `collect(indices, frameShape?)`
- Examples: `backend/pose_estimation/Perceiver.py`
- Pattern: Stateful object — `detect()` populates `self.keypoints`, then `collect()` extracts and optionally de-normalizes specific indices

**Camera (Iterator + Orchestrator):**
- Purpose: Turns OpenCV frame capture into a Python iterator; routes each frame through the active Exercise
- Examples: `backend/camera.py`
- Pattern: `__iter__` / `__next__` protocol; `exercises` dict maps string names to Exercise classes for lazy instantiation

## Entry Points

**Backend:**
- Location: `backend/run.py`
- Triggers: `python run.py` (development); calls `create_app()` from `backend/app/__init__.py`
- Responsibilities: Creates Flask app instance and starts dev server on port 5000

**Frontend:**
- Location: `frontend/src/main.tsx`
- Triggers: Vite dev server (`npm run dev`) or production build
- Responsibilities: Mounts React app with `BrowserRouter` and `Auth0Provider` wrapper; renders `<App />`

**Route Registration:**
- Location: `backend/app/__init__.py:51-52`
- Blueprints: `main` (no prefix) and `auth` (prefix `/api/auth`)

## Architectural Constraints

- **Threading:** Flask runs single-threaded by default in dev mode (`debug=True`). The global `cam` and `exercise` variables in `routes.py` are not protected by locks — concurrent requests would cause race conditions.
- **Global state:** `cam` (Camera) and `exercise` (str) are module-level mutable singletons in `backend/app/routes.py`. There is no per-user camera session; a single camera is shared by whoever hits the endpoint.
- **MJPEG streaming:** The video feed uses a synchronous generator (`gen_frames`) inside `stream_with_context`. This holds the request thread for the entire camera session.
- **Circular imports:** None detected.
- **Auth0 vs Flask-Login:** Both are installed and partially wired. The browser app wraps everything in `Auth0Provider`, but actual route protection and user identity use Flask-Login session cookies. The Auth0 React hooks are not called anywhere in the active code.

## Anti-Patterns

### Global Mutable Camera State

**What happens:** `cam` and `exercise` in `backend/app/routes.py` are module-level variables mutated by route handlers.
**Why it's wrong:** Any concurrent HTTP request can corrupt the camera state or change the exercise mid-session. Stopping the camera from one client affects all clients.
**Do this instead:** Store camera sessions keyed by user ID or session ID, initialized per-request or per-session. See `backend/app/routes.py:10-11`.

### Direct Gemini API Call from Browser

**What happens:** `ChatBot.tsx` calls `import.meta.env.VITE_GEMINI_API_URL` directly from the browser.
**Why it's wrong:** The API key is exposed to any user who inspects network traffic or the `.env` file. Rate limiting and cost control are impossible.
**Do this instead:** Proxy the Gemini call through a backend Flask endpoint that holds the API key server-side. See `frontend/src/components/ChatBot.tsx:95`.

### No Auth Guard on Frontend Routes

**What happens:** All React routes in `frontend/src/App.tsx` are publicly accessible. `NavBar` polls the auth endpoint to conditionally show links, but navigating directly to `/workouttracker` or `/profile` is not blocked.
**Why it's wrong:** Unauthenticated users land on protected pages; the backend returns 401 but the frontend shows broken UI instead of redirecting.
**Do this instead:** Wrap protected `<Route>` elements with a `ProtectedRoute` component that checks auth state and redirects to `/login`. See `frontend/src/App.tsx:6-24`.

## Error Handling

**Strategy:** Minimal — errors are largely caught in try/catch blocks in the frontend and logged to console. Backend returns HTTP error codes with JSON `{error: "..."}` bodies.

**Patterns:**
- Frontend fetch calls use `.catch(error => console.error(...))` without user-facing error display
- Backend auth routes return 400/401/415 with JSON error field
- `Perciever.collect()` raises `Exception` if `detect()` has not been called first (`backend/pose_estimation/Perceiver.py:24`)
- Exercise `process()` returns `{'grade': 'BAD', 'reps': 0, ...}` as a safe fallback when confidence is too low

## Cross-Cutting Concerns

**Logging:** `current_app.logger.info()` used sparingly in `routes.py`; most debug output is `print()` statements.
**Validation:** Input validation is minimal — auth routes check for existing email and required fields; exercise route checks against a hardcoded `valid_exercises` list.
**Authentication:** Session-cookie via Flask-Login. `@login_required` decorator guards `/api/mongowrite` and `/api/mongoget`. Camera and video endpoints are unprotected.

---

*Architecture analysis: 2026-05-19*
