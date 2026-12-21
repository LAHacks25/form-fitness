# Codebase Structure

**Analysis Date:** 2026-05-19

## Directory Layout

```
form-fitness/
├── backend/                        # Python Flask API + ML inference
│   ├── app/                        # Flask application package
│   │   ├── __init__.py             # App factory (create_app)
│   │   ├── routes.py               # Main blueprint: camera, video, workouts
│   │   ├── auth_routes.py          # Auth blueprint: register, login, profile
│   │   └── user_model.py           # User domain model (Flask-Login UserMixin)
│   ├── pose_estimation/            # Pose analysis ML pipeline
│   │   ├── Perceiver.py            # MoveNet TF Hub wrapper
│   │   ├── exercises/              # Exercise implementations
│   │   │   ├── Exercise.py         # Abstract base class
│   │   │   ├── pushups.py          # Pushups analyzer
│   │   │   ├── legraise.py         # Leg raise analyzer
│   │   │   └── shoulderpress.py    # Shoulder press analyzer
│   │   └── utils/
│   │       ├── angle.py            # 3-point joint angle computation
│   │       └── drawer.py           # Keypoint overlay debug helper
│   ├── camera.py                   # Camera orchestrator (OpenCV + exercise loop)
│   ├── config.py                   # Flask config class (reads .env)
│   ├── run.py                      # Dev server entry point
│   ├── Evaluator.py                # Standalone demo script (not used in app)
│   ├── environment.yml             # Conda environment spec
│   └── .env                        # Secrets (MONGO_URI, SECRET_KEY) — not committed
│
├── frontend/                       # React + TypeScript SPA
│   ├── src/
│   │   ├── main.tsx                # App entry point (BrowserRouter + Auth0Provider)
│   │   ├── App.tsx                 # Route definitions
│   │   ├── App.css                 # Root app styles
│   │   ├── globals.css             # Global CSS reset / variables
│   │   ├── index.css               # Base index styles
│   │   ├── vite-env.d.ts           # Vite env type declarations
│   │   ├── assets/                 # Static images (logo.svg, logo2.jpg, coachblaze.jpg)
│   │   ├── components/             # Reusable React components
│   │   │   ├── AuthForm.tsx        # Shared login/signup form
│   │   │   ├── AuthForm.css
│   │   │   ├── Carousel.tsx        # Image carousel
│   │   │   ├── Carousel.css
│   │   │   ├── ChatBot.tsx         # Coach Blaze AI chatbot
│   │   │   ├── ChatBot.css
│   │   │   ├── ChatBotIcon.tsx     # Chatbot avatar icon
│   │   │   ├── ChatForm.tsx        # Chat input form
│   │   │   ├── ChatMessage.tsx     # Single chat message bubble
│   │   │   ├── DashBoxes.tsx       # Dashboard split: video + data panes
│   │   │   ├── DashBoxes.css
│   │   │   ├── Data.tsx            # SSE-driven rep/grade display
│   │   │   ├── Data.css
│   │   │   ├── Image.tsx           # Generic image wrapper
│   │   │   ├── Image.css
│   │   │   ├── LogoutButton.tsx    # Logout action button
│   │   │   ├── LogoutButton.css
│   │   │   ├── Navbar.tsx          # Top navigation bar
│   │   │   ├── Navbar.css
│   │   │   ├── SideBar.tsx         # Side navigation (currently unused in routing)
│   │   │   ├── SideBar.css
│   │   │   ├── VideoFile.tsx       # MJPEG video feed <img> wrapper
│   │   │   └── VideoFile.css
│   │   └── pages/                  # Page-level components (one per route)
│   │       ├── home.tsx            # `/` — landing page
│   │       ├── home.css
│   │       ├── dashboard.tsx       # `/dashboard` — exercise selection + live session
│   │       ├── dashboard.css
│   │       ├── login.tsx           # `/login`
│   │       ├── login.css
│   │       ├── signup.tsx          # `/signup`
│   │       ├── signup.css
│   │       ├── profile.tsx         # `/profile` — user stats + logout
│   │       ├── profile.css
│   │       ├── video/
│   │       │   └── video.tsx       # `/video` — standalone video page (minimal)
│   │       └── workoutlogger/
│   │           ├── workoutlogger.tsx   # `/workouttracker` — workout CRUD UI
│   │           └── workoutlogger.css
│   ├── public/                     # Static assets served as-is by Vite
│   ├── index.html                  # HTML shell
│   ├── package.json                # npm dependencies
│   ├── package-lock.json
│   ├── vite.config.ts              # Vite config + /api proxy to Flask :5000
│   ├── tsconfig.json               # TypeScript project references
│   ├── tsconfig.app.json           # App TypeScript config
│   ├── tsconfig.node.json          # Node (Vite config) TypeScript config
│   └── eslint.config.js            # ESLint flat config
│
├── .planning/                      # GSD planning artifacts
│   └── codebase/                   # Codebase analysis documents
├── .claude/                        # Claude settings
├── .gitignore
├── README.md
└── package-lock.json               # Root-level lockfile (mostly empty placeholder)
```

## Directory Purposes

**`backend/app/`:**
- Purpose: Flask application package — factory, blueprints, and domain model
- Contains: `__init__.py` (factory), `routes.py` (main blueprint), `auth_routes.py` (auth blueprint), `user_model.py`
- Key files: `backend/app/__init__.py`, `backend/app/routes.py`

**`backend/pose_estimation/`:**
- Purpose: Self-contained ML inference pipeline for real-time pose analysis
- Contains: MoveNet wrapper, abstract exercise base, concrete exercise implementations, math utilities
- Key files: `backend/pose_estimation/Perceiver.py`, `backend/pose_estimation/exercises/Exercise.py`

**`backend/pose_estimation/exercises/`:**
- Purpose: One file per supported exercise type; each implements the `Exercise` interface
- Contains: `Exercise.py` (base), `pushups.py`, `legraise.py`, `shoulderpress.py`

**`backend/pose_estimation/utils/`:**
- Purpose: Pure math helpers shared across exercise implementations
- Contains: `angle.py` (joint angle), `drawer.py` (debug keypoint overlay)

**`frontend/src/components/`:**
- Purpose: Reusable UI building blocks; each component is co-located with its CSS file
- Contains: Navigation, forms, video display, data display, chatbot
- Key files: `frontend/src/components/DashBoxes.tsx`, `frontend/src/components/Data.tsx`, `frontend/src/components/Navbar.tsx`

**`frontend/src/pages/`:**
- Purpose: One file (+ CSS) per application route; pages compose components
- Contains: `home.tsx`, `dashboard.tsx`, `login.tsx`, `signup.tsx`, `profile.tsx`; sub-directories for multi-file pages
- Key files: `frontend/src/pages/dashboard.tsx`, `frontend/src/pages/workoutlogger/workoutlogger.tsx`

**`frontend/src/assets/`:**
- Purpose: Static image assets bundled by Vite
- Contains: `logo.svg`, `logo2.jpg`, `coachblaze.jpg`

## Key File Locations

**Entry Points:**
- `backend/run.py`: Flask dev server entry point — calls `create_app()` and starts on port 5000
- `frontend/src/main.tsx`: React app mount — wraps with `BrowserRouter` and `Auth0Provider`
- `frontend/src/App.tsx`: Client-side route table

**Configuration:**
- `backend/config.py`: Flask `Config` class — reads `SECRET_KEY` and `MONGO_URI` from environment
- `backend/.env`: Runtime secrets (not committed)
- `frontend/vite.config.ts`: Vite dev proxy (`/api` → `http://127.0.0.1:5000`)
- `frontend/.env`: Frontend env vars including `VITE_GEMINI_API_URL`
- `backend/environment.yml`: Conda environment with all Python dependencies

**Core Logic:**
- `backend/app/__init__.py`: App factory — MongoDB connection, Bcrypt, LoginManager, blueprint registration
- `backend/camera.py`: Camera iterator and exercise routing
- `backend/pose_estimation/Perceiver.py`: MoveNet inference wrapper
- `backend/pose_estimation/exercises/Exercise.py`: Exercise abstract base class

**API Routes:**
- `backend/app/routes.py`: `/api/video_feed`, `/api/stop_camera`, `/api/pushup_data_stream`, `/api/send_string`, `/api/mongowrite`, `/api/mongoget`, `/api/ping`
- `backend/app/auth_routes.py`: `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/profile`, `/api/auth/update_profile`, `/api/auth/check_auth`

**Testing:**
- Not present — no test files or test framework configuration detected.

## Naming Conventions

**Files:**
- Python modules: `snake_case.py` — e.g., `auth_routes.py`, `user_model.py`, `pushups.py`
- Python classes: `PascalCase` within snake_case files — e.g., `Perciever` in `Perceiver.py` (note: typo in class name — class is `Perciever`, file is `Perceiver`)
- React components: `PascalCase.tsx` — e.g., `DashBoxes.tsx`, `ChatBot.tsx`, `AuthForm.tsx`
- React pages: `lowercase.tsx` — e.g., `dashboard.tsx`, `home.tsx`, `profile.tsx`
- CSS files: same name as their component — e.g., `DashBoxes.css` next to `DashBoxes.tsx`

**Directories:**
- Python packages: `snake_case` — e.g., `pose_estimation/`, `exercises/`, `utils/`
- Frontend feature directories: `lowercase` — e.g., `workoutlogger/`, `video/`
- Frontend shared dirs: `lowercase` — `components/`, `pages/`, `assets/`

**Variables and Functions:**
- Python: `snake_case` for functions and variables, `PascalCase` for classes
- TypeScript: `camelCase` for variables and functions, `PascalCase` for components, interfaces, and types
- CSS class names: `camelCase` in JSX className strings — e.g., `dashboardContainer`, `selectionContainer`

## Where to Add New Code

**New Exercise Type (backend):**
- Implementation: `backend/pose_estimation/exercises/<exercisename>.py` — subclass `Exercise`, implement `verify()`, `grade()`, `update_reps()`, `process()`
- Register in camera map: `backend/camera.py` — add to `exercises` dict (line 7)
- Register in route validation: `backend/app/routes.py` — add to `valid_exercises` list (line 112)
- Add to frontend dropdown: `frontend/src/pages/dashboard.tsx` — add `<option>` element (line 62-67)
- Add label mapping: `frontend/src/components/DashBoxes.tsx` — extend `useEffect` label map (line 16-22)

**New API Endpoint:**
- Auth-related: add to `backend/app/auth_routes.py` using the `auth` Blueprint
- Feature routes: add to `backend/app/routes.py` using the `main` Blueprint
- Protect with `@login_required` if the endpoint requires authentication

**New Frontend Page:**
- Implementation: `frontend/src/pages/<pagename>.tsx` + `frontend/src/pages/<pagename>.css`
- Register route: `frontend/src/App.tsx` — add a `<Route path="..." element={<PageComponent />} />` entry

**New Reusable Component:**
- Implementation: `frontend/src/components/<ComponentName>.tsx` + `frontend/src/components/<ComponentName>.css`
- Co-locate the CSS file with the component file

**Shared Utilities (backend):**
- Math/geometry helpers: `backend/pose_estimation/utils/<utility>.py`
- App-level helpers: create `backend/app/utils.py` (does not exist yet)

## Special Directories

**`backend/__pycache__/` and `backend/app/__pycache__/`:**
- Purpose: Python bytecode cache
- Generated: Yes
- Committed: No (should be in .gitignore; currently partially tracked per git status)

**`frontend/node_modules/`:**
- Purpose: npm package dependencies
- Generated: Yes (via `npm install`)
- Committed: No

**`frontend/public/`:**
- Purpose: Static files served verbatim at root URL by Vite
- Generated: No
- Committed: Yes

**`.planning/codebase/`:**
- Purpose: GSD codebase analysis documents consumed by plan and execute commands
- Generated: Yes (by `/gsd:map-codebase`)
- Committed: Optional (team preference)

---

*Structure analysis: 2026-05-19*
