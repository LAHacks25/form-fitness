---
phase: 01-backend-refactor
plan: "01"
subsystem: backend+frontend
tags: [bug-fix, test-infra, pytest, vitest, typescript]
dependency_graph:
  requires: []
  provides: [wave-0-test-infra, REF-07, REF-08, REF-09, REF-10, REF-11, REF-13]
  affects:
    - backend/pose_estimation/exercises/pushups.py
    - backend/app/auth_routes.py
    - frontend/src/components/LogoutButton.tsx
    - frontend/src/App.tsx
    - frontend/src/pages/workoutlogger/workoutlogger.tsx
tech_stack:
  added:
    - pytest==7.4.4 (backend test runner)
    - pytest-flask==1.3.0 (Flask test client fixtures)
    - vitest@2.1.9 (frontend test runner)
    - "@testing-library/react@16.3.0" (React component testing)
    - "@testing-library/jest-dom@6.6.3" (custom DOM matchers)
    - "@testing-library/user-event@14.5.2" (user interaction simulation)
    - jsdom@25.0.1 (browser environment for vitest)
  patterns:
    - pytest fixture with monkeypatching of tensorflow_hub.load before TF Hub network call
    - vitest + jsdom for React component testing
    - Deferred promise pattern for async ordering assertions
key_files:
  created:
    - backend/pyproject.toml
    - backend/tests/__init__.py
    - backend/tests/conftest.py
    - backend/tests/test_pushups.py
    - backend/tests/test_auth_routes.py
    - frontend/vitest.config.ts
    - frontend/src/test/setup.ts
    - frontend/src/App.test.tsx
    - frontend/src/components/__tests__/LogoutButton.test.tsx
    - frontend/src/pages/workoutlogger/__tests__/workoutlogger.test.tsx
  modified:
    - backend/environment.yml (appended pytest==7.4.* and pytest-flask==1.3.*)
    - backend/pose_estimation/exercises/pushups.py (deleted lines 82-84)
    - backend/app/auth_routes.py (line 95: getattr fallback)
    - frontend/src/components/LogoutButton.tsx (line 12: added await)
    - frontend/src/App.tsx (deleted duplicate /dashboard Route on line 20)
    - frontend/src/pages/workoutlogger/workoutlogger.tsx (deleted initialWorkouts lines 21-32; changed workouts.map to filtered.map)
    - frontend/package.json (added test scripts + 6 devDependencies)
decisions:
  - "App fixture skips (pytest.skip) instead of yielding None when MongoDB unavailable — avoids pytest-flask plugin conflict with NoneType object"
  - "vitest.config.ts wraps @vitejs/plugin-react so TSX compilation works in test environment"
  - "test_auth_routes.py is marked skip (not fail) when Atlas auth credentials absent — acceptable for CI"
metrics:
  duration: "~25 minutes"
  completed: "2026-05-19"
  tasks_completed: 3
  files_created: 10
  files_modified: 7
  tests_added: 8
---

# Phase 1 Plan 01: Bug Fixes + Wave 0 Test Infrastructure Summary

**One-liner:** Five surgical one-line bug fixes across backend/frontend with pytest+vitest Wave 0 test infrastructure and stubbed MoveNet conftest fixture.

---

## What Was Done

### Task 1 — Install Wave 0 Test Infrastructure (commit c5ec099)

**Backend:**
- `backend/environment.yml`: Appended two lines to `pip:` section — `pytest==7.4.*` and `pytest-flask==1.3.*`
- `backend/pyproject.toml`: Created with `[tool.pytest.ini_options]` declaring `testpaths = ["tests"]` and `pythonpath = ["."]`
- `backend/tests/__init__.py`: Empty file (marks tests/ as a package)
- `backend/tests/conftest.py`: Three fixtures:
  - `stub_movenet` (autouse) — monkeypatches `tensorflow_hub.load` to return a FakeModule with `signatures['serving_default']` returning `{'output_0': np.zeros((1, 1, 17, 3))}`. Runs before every test; prevents TF Hub network calls.
  - `app` — imports `create_app()` after stub is in place; yields Flask app with `TESTING=True`; skips (not errors) if MongoDB unavailable.
  - `client` — returns `app.test_client()`

**Frontend:**
- `frontend/package.json`: Added `test` and `test:watch` scripts; added 6 devDependencies (`vitest@^2.1`, `@vitest/ui@^2.1`, `@testing-library/react@^16`, `@testing-library/jest-dom@^6`, `@testing-library/user-event@^14`, `jsdom@^25`)
- `frontend/vitest.config.ts`: Created with `environment: 'jsdom'`, `setupFiles: './src/test/setup.ts'`, `globals: true`
- `frontend/src/test/setup.ts`: Single line — `import '@testing-library/jest-dom';`

### Task 2 — Five One-Line Bug Fixes (commit a27124e)

| Req | File | Change |
|-----|------|--------|
| REF-07 | `backend/pose_estimation/exercises/pushups.py` | **Deleted lines 82-84**: `self.perceiver.detect(frame)` + `if not self.verify(): return` from `update_reps()`. `update_reps()` now begins directly with `h, w, _ = frame.shape`. `process()` on line 29 still calls `detect()` exactly once per frame. |
| REF-08 | `backend/app/auth_routes.py` | **Line 95**: Changed `'username': current_user.username,` to `'username': getattr(current_user, 'username', None),`. Mirrors the existing `check_auth` pattern on line 128. |
| REF-09 | `frontend/src/components/LogoutButton.tsx` | **Line 12**: Changed `const data = response.json();` to `const data = await response.json();`. `handleClick` is already `async`. |
| REF-10 | `frontend/src/App.tsx` | **Deleted line 20** (duplicate `<Route path="/dashboard" element={<Dashboard />} />`). Only one `/dashboard` Route remains (original on line 16). |
| REF-11 | `frontend/src/pages/workoutlogger/workoutlogger.tsx` | Two edits: (a) **Deleted lines 21-32** (`initialWorkouts` dead constant — never referenced after `useState<Workout[]>([])`); (b) **Line 166**: Changed `{workouts.map((w) => (` to `{filtered.map((w) => (`. |
| REF-13 | `frontend/tsconfig.app.json` | **No change needed** — `"strict": true` already present. `npx tsc --noEmit` exits 0 after all frontend edits. |

### Task 3 — Regression Tests (commit ac9bf42)

**Test files added (5 files, 8 test cases total):**

| File | Tests | REF |
|------|-------|-----|
| `backend/tests/test_pushups.py` | 2 | REF-07 |
| `backend/tests/test_auth_routes.py` | 1 (skipped without MongoDB) | REF-08 |
| `frontend/src/App.test.tsx` | 1 | REF-10 |
| `frontend/src/components/__tests__/LogoutButton.test.tsx` | 2 | REF-09 |
| `frontend/src/pages/workoutlogger/__tests__/workoutlogger.test.tsx` | 3 | REF-11 |

**Key test patterns:**
- `test_pushups.py`: Mock perceiver with `collect_side_effect` returning (N, 3) arrays; asserts `mock.detect.call_count == 1` after one `process()` call, `== 2` after two calls.
- `test_auth_routes.py`: Live MongoDB test (register → login → GET /api/auth/profile); skips via `pytest.skip()` in `app` fixture when Atlas auth fails.
- `LogoutButton.test.tsx`: Deferred promise pattern — asserts `mockNavigate` is NOT called before `resolveJson()` fires, then IS called after resolution.
- `workoutlogger.test.tsx`: Mocks `/api/mongoget` fetch; types "leg" via `userEvent`; asserts "Push Day" absent, "Leg Day" present.
- `App.test.tsx`: Static file read via Node's `readFileSync`; asserts exactly one `path="/dashboard"` match.

---

## Verification Results

| Check | Command | Result |
|-------|---------|--------|
| REF-07 | `grep -c "self.perceiver.detect" pushups.py` | 1 (only inside process()) |
| REF-08 | `grep -c "current_user.username" auth_routes.py` | 0 |
| REF-09 | `grep -c "await response.json" LogoutButton.tsx` | 1 |
| REF-10 | `grep -c 'path="/dashboard"' App.tsx` | 1 |
| REF-11 filtered.map | `grep -c "filtered.map" workoutlogger.tsx` | 1 |
| REF-11 no workouts.map | `grep -c "workouts.map" workoutlogger.tsx` | 0 |
| REF-11 no initialWorkouts | `grep -c "initialWorkouts" workoutlogger.tsx` | 0 |
| REF-13 | `cd frontend && npx tsc --noEmit` | exits 0 |
| Backend tests | `cd backend && pytest tests/ -x -q` | 2 passed, 1 skipped |
| Frontend tests | `cd frontend && npx vitest run` | 6 passed |

---

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] pytest-flask plugin conflict when app fixture yields None**
- **Found during:** Task 3 — first run of `test_auth_routes.py`
- **Issue:** When `create_app()` raised `OperationFailure` (MongoDB auth failure), the `app` fixture yielded `None`. `pytest-flask 1.3.0`'s `_monkeypatch_response_class` autouse fixture runs before the test body and calls `app.response_class` — crashing with `AttributeError: 'NoneType' object has no attribute 'response_class'`.
- **Fix:** Changed the `app` fixture to call `pytest.skip()` inside the `except Exception` block rather than `yield None`. This short-circuits the entire test collection before `pytest-flask` can attempt attribute access.
- **Files modified:** `backend/tests/conftest.py`
- **Commit:** ac9bf42 (included in Task 3 commit)

---

## Known Stubs

None — all edits wire real data paths. The `initialWorkouts` constant that was a stub has been deleted.

---

## Threat Flags

None — this plan makes no changes to network endpoints, auth flows, file access patterns, or schema definitions. All changes are internal logic corrections and test infrastructure.

---

## Requirements Covered

| Requirement | Status |
|-------------|--------|
| REF-07 | Complete — detect() called exactly once per frame |
| REF-08 | Complete — getattr fallback prevents AttributeError |
| REF-09 | Complete — await before navigate() |
| REF-10 | Complete — exactly one /dashboard Route |
| REF-11 | Complete — filtered.map renders search results |
| REF-13 | Complete — strict:true confirmed; tsc exits 0 |

---

## Commits

| Hash | Message |
|------|---------|
| c5ec099 | chore(01-01): install Wave 0 test infrastructure (pytest + vitest) |
| a27124e | fix(01-01): land five one-line bug fixes (REF-07/08/09/10/11) + REF-13 confirm |
| ac9bf42 | test(01-01): add regression tests for REF-07/08/09/10/11 |
