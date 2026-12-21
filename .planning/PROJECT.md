# Form Fitness

## What This Is

Form Fitness is a real-time exercise form-coaching web app that uses webcam pose estimation (Google MoveNet via TensorFlow Hub) to count reps and grade form for pushups, leg raises, and shoulder presses. It was built as a hackathon project and is now being modernized into a polished, containerized, security-hardened application with an Apple Fitness–style UI.

## Core Value

A user opens the dashboard, picks an exercise, and gets live, accurate rep counting and form grading from their webcam — no install, no setup. Everything else (auth, history, chatbot coach) serves this loop.

## Requirements

### Validated

<!-- Capabilities already shipped in the hackathon build. Confirmed by the codebase map. -->

- ✓ Webcam pose estimation pipeline (MoveNet via TF Hub) — existing
- ✓ Real-time rep counting for pushups, leg raise, shoulder press — existing
- ✓ Per-exercise form grading via joint-angle thresholds — existing
- ✓ MJPEG live video feed served from Flask (`/api/video_feed`) — existing
- ✓ SSE-driven rep/grade stream to React frontend (`/api/pushup_data_stream`) — existing
- ✓ Email/password auth (Flask-Login + bcrypt + MongoDB users collection) — existing
- ✓ Workout logger CRUD UI — existing (search filter currently broken — fix in scope)
- ✓ Gemini-powered "Coach Blaze" chatbot — existing
- ✓ React Router SPA with dashboard, home, login, signup, profile, workout-logger pages — existing

### Active

<!-- New scope for this milestone. Hypotheses until shipped. -->

**UI Revamp**
- [ ] Apple Fitness–style visual language: rounded cards, soft shadows, ring/progress visuals, dark-first
- [ ] Migrate styling foundation to Tailwind CSS + shadcn/ui
- [ ] Preserve thematic accent colors (violet `#6c3bee`, dark teal `#2d4849`, muted red `#7D3C3C`) as accents within a dark-mode-primary theme
- [ ] Redesign Dashboard (hero page — live video + rep counter + grade)
- [ ] Redesign Home / landing page
- [ ] Redesign Workout Logger
- [ ] Redesign Login / Signup / Profile flows
- [ ] Consistent component library used across all pages (no per-page CSS sprawl)

**Refactor & Security Hardening**
- [ ] Fix CORS wildcard — restrict origins to known hosts
- [ ] Enable session cookie flags (`HTTPOnly`, `SameSite=Lax`, `Secure` in prod)
- [ ] Fail-fast on missing `SECRET_KEY`
- [ ] Move `DEBUG` to env (`FLASK_DEBUG`), default false
- [ ] Add input validation for `/api/auth/register` and `/api/auth/login` (pydantic / schema validation)
- [ ] Remove unused Auth0 SDK and `Auth0Provider` wrapper from frontend
- [ ] Refactor backend into clean service layers (camera service, auth service, workout service)
- [ ] Replace module-level `global cam` / `global exercise` with a request- or session-scoped registry
- [ ] Bake MoveNet weights into the image (no runtime TF Hub fetch)
- [ ] Remove double `perceiver.detect()` call per frame in pushups
- [ ] Frontend: strict TypeScript (`"strict": true` everywhere), eliminate `any`
- [ ] Fix known bugs: workout search filter, duplicate `/dashboard` route, `LogoutButton` missing `await`, `username` `AttributeError` in `/profile`

**Containerization**
- [ ] Multi-stage `Dockerfile` for backend (slim Python, gunicorn)
- [ ] Multi-stage `Dockerfile` for frontend (Vite build → nginx serve)
- [ ] `docker-compose.yml` with backend, frontend, MongoDB services
- [ ] Healthchecks for all services
- [ ] `.env.example` files documenting required env vars
- [ ] Single-command bring-up (`docker compose up`) gets the full app running locally

### Out of Scope

<!-- Explicit boundaries. -->

- Mobile native apps — web only; Apple Fitness *aesthetic*, not iOS app
- Multi-user concurrent camera streams — refactor enables it architecturally but UX/queueing is deferred
- New exercise types — only the existing pushups, leg raise, shoulder press are in scope
- Migrating Mongo Atlas to self-hosted prod — Docker compose includes Mongo for *local dev*; prod backing store is a separate decision
- Replacing custom Flask auth with Auth0 — removing the SDK only; keep Flask-Login as the auth source of truth
- Real CI/CD pipeline (GitHub Actions, deployments) — Dockerfile + compose is the deliverable, not deployment

## Context

**Technical environment:**
- Backend: Python 3.10, Flask 3.1, Flask-Login, Flask-Bcrypt, pymongo, OpenCV, TensorFlow 2.19 + TF Hub MoveNet
- Frontend: React 19, TypeScript 5.7, Vite 6, React Router 7, Auth0 SDK (to be removed)
- Data: MongoDB Atlas free tier (currently active; subject to pause cycles — Docker compose with local Mongo solves this for dev)
- Pose model: MoveNet SinglePose Lightning v4, loaded from TF Hub at runtime

**Prior work / known issues:**
- Hackathon-velocity codebase: global mutable state, dead Auth0 wiring, hardcoded debug, no input validation
- Codebase map produced 2026-05-19 — see `.planning/codebase/CONCERNS.md` for the full catalog of bugs, security issues, and tech debt
- All 6 security findings and 5 active bugs from CONCERNS.md are part of Active requirements above

**User context:**
- Solo developer reviving a hackathon project a year later
- Wants polish (UI), safety (refactor), and portability (Docker) — in that order of visible impact
- Comfortable with breaking changes — no external users to preserve API contracts for

## Constraints

- **Tech stack**: Must keep Python/Flask backend and React/TS frontend (no full rewrite) — refactor in place
- **ML model**: MoveNet stays as the pose engine — proven to work, swapping it is out of scope
- **Color palette**: Existing thematic colors (violet/teal/red) must remain identifiable in the new dark-mode design
- **Webcam access**: Pose pipeline requires webcam — accept browser permission UX
- **Dependencies**: Backend uses Conda for ML deps; Docker image must replicate this (multi-stage or use micromamba)
- **No new exercises**: Refactor must keep the existing `Exercise` abstract base + 3 concrete implementations functional

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Apple Fitness–style UI direction | User-selected during questioning — dark, rounded, progress-ring aesthetic fits the workout domain | — Pending |
| Dark mode primary | Camera/video content reads better on dark; matches gym/fitness vibe | — Pending |
| Tailwind + shadcn/ui as new styling foundation | Largest refactor, biggest payoff — drop-in modern components + full theming + easy dark mode | — Pending |
| Full restructure refactor | User explicitly chose maximalist refactor scope (concerns + bugs + tech debt + structure + pydantic + strict TS) | — Pending |
| Breaking changes OK | Solo user, no external API consumers to preserve | — Pending |
| Drop Auth0 SDK entirely | Dead code today; custom Flask-Login auth already works | — Pending |
| Prod-ready Docker (multi-stage, nginx, healthchecks) | User chose deployable-ready over dev-only | — Pending |
| Local Mongo in docker-compose | Removes Atlas dependency for dev (Atlas keeps pausing on free tier) | — Pending |
| Bake MoveNet weights into the image | Eliminates runtime TF Hub fetch — faster startup, works offline | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-05-19 after initialization*
