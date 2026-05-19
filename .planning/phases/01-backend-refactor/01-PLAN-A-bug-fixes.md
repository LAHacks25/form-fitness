---
phase: 01-backend-refactor
plan: A
type: execute
wave: 1
depends_on: []
files_modified:
  - backend/pose_estimation/exercises/pushups.py
  - backend/app/auth_routes.py
  - frontend/src/components/LogoutButton.tsx
  - frontend/src/App.tsx
  - frontend/src/pages/workoutlogger/workoutlogger.tsx
  - backend/environment.yml
  - backend/pyproject.toml
  - backend/tests/__init__.py
  - backend/tests/conftest.py
  - backend/tests/test_pushups.py
  - backend/tests/test_auth_routes.py
  - frontend/package.json
  - frontend/vitest.config.ts
  - frontend/src/test/setup.ts
  - frontend/src/components/__tests__/LogoutButton.test.tsx
  - frontend/src/pages/workoutlogger/__tests__/workoutlogger.test.tsx
  - frontend/src/App.test.tsx
autonomous: true
requirements:
  - REF-07
  - REF-08
  - REF-09
  - REF-10
  - REF-11
  - REF-13
must_haves:
  truths:
    - "Pushup `update_reps()` no longer calls `perceiver.detect()` — exactly one detect() per frame"
    - "GET /api/auth/profile never raises AttributeError on a user without `username`"
    - "Clicking LogoutButton awaits the fetch JSON response before navigating to /"
    - "Only one Route entry for `/dashboard` exists in App.tsx"
    - "Typing in the WorkoutLogger search box visibly filters the rendered list"
    - "`cd frontend && npx tsc --noEmit` exits 0 with `\"strict\": true` set in tsconfig.app.json"
    - "Wave 0 test infrastructure (pytest, pytest-flask, vitest, @testing-library/react) is installed and conftest provides a stubbed MoveNet fixture"
  artifacts:
    - path: "backend/pyproject.toml"
      provides: "pytest registration (testpaths=tests)"
      contains: "[tool.pytest.ini_options]"
    - path: "backend/tests/conftest.py"
      provides: "Flask app fixture with stubbed MoveNet module (no TF Hub fetch)"
      contains: "stub_movenet"
    - path: "backend/tests/test_pushups.py"
      provides: "REF-07 regression test — counts detect() calls in update_reps()"
      contains: "def test_update_reps_does_not_call_detect"
    - path: "backend/tests/test_auth_routes.py"
      provides: "REF-08 regression test — /api/auth/profile returns 200 without username"
      contains: "def test_profile_no_username_returns_200"
    - path: "frontend/vitest.config.ts"
      provides: "Vitest config wired to @testing-library/react"
      contains: "jsdom"
    - path: "frontend/src/components/__tests__/LogoutButton.test.tsx"
      provides: "REF-09 regression test — awaits response.json before navigate"
      contains: "fireEvent.click"
    - path: "frontend/src/pages/workoutlogger/__tests__/workoutlogger.test.tsx"
      provides: "REF-11 regression test — search filter hides non-matching workouts"
      contains: "filtered"
    - path: "frontend/src/App.test.tsx"
      provides: "REF-10 regression — only one /dashboard Route"
      contains: "/dashboard"
  key_links:
    - from: "backend/pose_estimation/exercises/pushups.py::update_reps"
      to: "Perciever.detect"
      via: "MUST NOT call — process() already called detect() earlier in the same frame"
      pattern: "self.perceiver.detect"
    - from: "backend/app/auth_routes.py::profile"
      to: "current_user.username"
      via: "getattr fallback to None"
      pattern: "getattr\\(current_user, ['\"]username['\"], None\\)"
    - from: "frontend/src/components/LogoutButton.tsx::handleClick"
      to: "response.json()"
      via: "await keyword"
      pattern: "await response.json"
    - from: "frontend/src/App.tsx"
      to: "<Route path=\"/dashboard\""
      via: "exactly one occurrence"
      pattern: "path=\"/dashboard\""
    - from: "frontend/src/pages/workoutlogger/workoutlogger.tsx::list render"
      to: "filtered array"
      via: "filtered.map (not workouts.map)"
      pattern: "filtered\\.map"
---

<objective>
Land Phase 1's low-risk bug fixes and stand up the test infrastructure that Plans B and C will lean on for regression coverage.

Purpose: Close the five concrete known bugs (REF-07/08/09/10/11) without touching any architecture, confirm TypeScript strict mode (REF-13) is green and locked in, and install pytest + vitest so the deeper refactors in Plans B and C can ship with executable verification rather than manual smoke tests alone.

Output: One-line code fixes in five files, plus a Wave 0 test-infra commit (pyproject.toml, conftest.py with stubbed MoveNet, vitest.config.ts, and the five seed regression tests listed in VALIDATION.md). No new endpoints, no service-layer changes, no schema work.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/ROADMAP.md
@.planning/STATE.md
@.planning/REQUIREMENTS.md
@.planning/research/SUMMARY.md
@.planning/codebase/CONCERNS.md
@.planning/phases/01-backend-refactor/01-RESEARCH.md
@.planning/phases/01-backend-refactor/01-VALIDATION.md

<interfaces>
<!-- Exact line/value references the executor needs. Source files cited; do not re-discover. -->

REF-07 — backend/pose_estimation/exercises/pushups.py
  Lines 81-84 of update_reps() currently read:
    self.perceiver.detect(frame)       # line 82 — REDUNDANT (process() already called detect at line 29)
    if not self.verify():              # line 83 — REDUNDANT (process() already gated on verify())
        return                          # line 84
  Keep `h, w, _ = frame.shape` (line 85) as the new first line of update_reps().

REF-08 — backend/app/auth_routes.py
  Line 95 currently reads:  'username': current_user.username,
  Pattern to mirror is line 128 in the same file (check_auth route):
    'username': getattr(current_user, 'username', None)
  The User class (backend/app/user_model.py) sets only `self.id` and `self.email` — `username` is not an attribute on freshly registered users.

REF-09 — frontend/src/components/LogoutButton.tsx
  Line 12 currently reads:  const data = response.json();
  Change to:                const data = await response.json();
  Surrounding function (handleClick) is already async.

REF-10 — frontend/src/App.tsx
  Lines 16 and 20 both register <Route path="/dashboard" element={<Dashboard />} />.
  Delete the second occurrence on line 20. The first occurrence on line 16 is canonical.

REF-11 — frontend/src/pages/workoutlogger/workoutlogger.tsx
  Line 125 already computes `filtered = workouts.filter(...)`.
  Line 166 currently reads:  {workouts.map((w) => (
  Change to:                 {filtered.map((w) => (
  Also remove the dead `initialWorkouts` constant at lines 21-32 (CONCERNS.md: Tech Debt — unused dummy data).

REF-13 — frontend/tsconfig.app.json
  Line 19 already has `"strict": true`. `npx tsc --noEmit` currently exits 0 (RESEARCH.md verified this 2026-05-19).
  This requirement is confirm-and-lock: re-run tsc after the four other frontend edits, ensure still clean. No code change needed if tsc stays green.

Wave 0 test infrastructure (per VALIDATION.md) — files to create:
  - backend/pyproject.toml:
      [tool.pytest.ini_options]
      testpaths = ["tests"]
  - backend/environment.yml — append to `pip:` section:
      - pytest==7.4.*
      - pytest-flask==1.3.*
  - backend/tests/__init__.py (empty file)
  - backend/tests/conftest.py:
      Provide an `app` fixture that calls create_app() with MoveNet stubbed.
      Stub: monkeypatch `tensorflow_hub.load` BEFORE importing create_app to return a fake module exposing `.signatures['serving_default']` returning `{'output_0': np.zeros((1,1,17,3))}`.
  - backend/tests/test_pushups.py: REF-07 regression — instantiate Pushups with a Mock perceiver; call process(fake_frame); assert mock_perceiver.detect.call_count == 1.
  - backend/tests/test_auth_routes.py: REF-08 regression — log in test client; GET /api/auth/profile; expect 200 with `username` key present and value None (not 500).
  - frontend/package.json — add devDependencies:
      "vitest": "^2.1.x",
      "@vitest/ui": "^2.1.x",
      "@testing-library/react": "^16.x",
      "@testing-library/jest-dom": "^6.x",
      "@testing-library/user-event": "^14.x",
      "jsdom": "^25.x"
    and add scripts:
      "test": "vitest run",
      "test:watch": "vitest"
  - frontend/vitest.config.ts:
      defineConfig({ test: { environment: 'jsdom', setupFiles: './src/test/setup.ts', globals: true } })
  - frontend/src/test/setup.ts: `import '@testing-library/jest-dom';`
  - frontend/src/components/__tests__/LogoutButton.test.tsx: REF-09 regression — mock global.fetch to return a response whose .json() resolves after a tick; click button; assert mockNavigate is called AFTER fetch.json resolves.
  - frontend/src/pages/workoutlogger/__tests__/workoutlogger.test.tsx: REF-11 regression — mock /api/mongoget to return two workouts ("Push Day", "Leg Day"); type "leg" in the search box; assert only "Leg Day" is rendered.
  - frontend/src/App.test.tsx: REF-10 regression — read App.tsx as text and assert exactly one occurrence of `path="/dashboard"` (simple static check; rendering full router is overkill here).
</interfaces>
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Install Wave 0 test infrastructure (pytest + vitest)</name>
  <files>backend/environment.yml, backend/pyproject.toml, backend/tests/__init__.py, backend/tests/conftest.py, frontend/package.json, frontend/vitest.config.ts, frontend/src/test/setup.ts</files>
  <read_first>
    - .planning/phases/01-backend-refactor/01-VALIDATION.md (Test Infrastructure + Wave 0 Requirements sections)
    - .planning/phases/01-backend-refactor/01-RESEARCH.md (Environment Availability section)
    - backend/environment.yml (current dependency layout — append to the pip: block, do not rewrite the file)
    - frontend/package.json (current devDependencies — add to that object, do not rewrite)
    - backend/app/__init__.py (the create_app() factory the conftest fixture must call)
    - backend/pose_estimation/Perceiver.py (what `tensorflow_hub.load` returns, so the stub matches the shape)
  </read_first>
  <behavior>
    - After this task: `cd backend && pytest --collect-only` discovers `tests/` directory (zero tests yet, but discovery succeeds).
    - After this task: `cd frontend && npx vitest run --reporter=basic` exits 0 (zero tests yet, but config loads).
    - `backend/tests/conftest.py` exposes an `app` pytest fixture that returns a Flask app from `create_app()` with `tensorflow_hub.load` monkeypatched BEFORE create_app() runs — no TF Hub network call during test runs.
    - The stub returned by the monkeypatched hub.load must expose `.signatures['serving_default'](tf.constant(...))` returning a dict with key `'output_0'` whose value is `np.zeros((1, 1, 17, 3))` (matches the shape Perciever.detect expects).
  </behavior>
  <action>
    Append to `backend/environment.yml` pip: section the lines `- pytest==7.4.*` and `- pytest-flask==1.3.*` (preserve existing entries). Create `backend/pyproject.toml` with a `[tool.pytest.ini_options]` block declaring `testpaths = ["tests"]` and `pythonpath = ["."]` (so `from app import create_app` resolves from backend/). Create empty `backend/tests/__init__.py`. Create `backend/tests/conftest.py` exposing two pytest fixtures: (1) an autouse `stub_movenet` fixture that monkeypatches `tensorflow_hub.load` to return a fake module with a `signatures` dict whose `'serving_default'` callable returns `{'output_0': np.zeros((1, 1, 17, 3))}` — this must run BEFORE the app factory imports Perciever; (2) an `app` fixture that imports `create_app` from `app` and yields the resulting Flask app with TESTING=True. Add a `client` fixture returning `app.test_client()`. Do NOT load real MoveNet at test time.

    For frontend: add devDependencies `vitest@^2.1`, `@vitest/ui@^2.1`, `@testing-library/react@^16`, `@testing-library/jest-dom@^6`, `@testing-library/user-event@^14`, `jsdom@^25` to `frontend/package.json`; add `"test": "vitest run"` and `"test:watch": "vitest"` to scripts. Create `frontend/vitest.config.ts` with `defineConfig({ test: { environment: 'jsdom', setupFiles: './src/test/setup.ts', globals: true } })`. Create `frontend/src/test/setup.ts` containing only `import '@testing-library/jest-dom';`. After editing package.json run `npm install` inside `frontend/` to materialize the lockfile entries. Do not touch any production source in this task.
  </action>
  <verify>
    <automated>cd backend && python -m pytest --collect-only 2>&1 | grep -E "no tests ran|collected 0 items" && cd ../frontend && npx vitest run --reporter=basic 2>&1 | grep -E "no test files|0 passed|No test files found"</automated>
  </verify>
  <acceptance_criteria>
    - File exists: `backend/pyproject.toml` contains the literal string `[tool.pytest.ini_options]`
    - File exists: `backend/tests/conftest.py` contains the literal string `tensorflow_hub` (proof the stub is wired) AND the literal string `def app`
    - `grep -c "pytest" backend/environment.yml` returns at least 1
    - File exists: `frontend/vitest.config.ts` contains the literal string `jsdom`
    - File exists: `frontend/src/test/setup.ts` contains `@testing-library/jest-dom`
    - `grep -c '"vitest"' frontend/package.json` returns at least 1
    - Command: `cd backend && python -m pytest --collect-only` exits 0
    - Command: `cd frontend && npx vitest run --reporter=basic` exits 0
  </acceptance_criteria>
  <done>Pytest discovers an empty `tests/` directory in backend; vitest runs with no test files in frontend; the MoveNet stub fixture is in place and create_app() can be imported under test without hitting TF Hub.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Land the five one-line bug fixes (REF-07/08/09/10/11) and the REF-13 confirmation</name>
  <files>backend/pose_estimation/exercises/pushups.py, backend/app/auth_routes.py, frontend/src/components/LogoutButton.tsx, frontend/src/App.tsx, frontend/src/pages/workoutlogger/workoutlogger.tsx</files>
  <read_first>
    - backend/pose_estimation/exercises/pushups.py (the full file — lines 28-48 are process(), lines 81-104 are update_reps())
    - backend/app/auth_routes.py (lines 89-96 for profile route, lines 120-130 for the check_auth pattern to mirror)
    - backend/app/user_model.py (confirm User has no `username` attribute — explains why REF-08 is needed)
    - frontend/src/components/LogoutButton.tsx (the whole file is 23 lines — line 12 is the fix)
    - frontend/src/App.tsx (lines 14-22 — Routes block with duplicate /dashboard)
    - frontend/src/pages/workoutlogger/workoutlogger.tsx (line 125 computes `filtered`, line 166 renders `workouts.map`; lines 21-32 are dead `initialWorkouts`)
    - frontend/tsconfig.app.json (confirm strict is already true)
    - .planning/phases/01-backend-refactor/01-RESEARCH.md "Code Examples" section (verbatim before/after for each fix)
  </read_first>
  <behavior>
    - REF-07: After the change, in pushups.py `update_reps()`, there are zero calls to `self.perceiver.detect(...)`. `process()` still calls detect exactly once on line 29.
    - REF-08: `GET /api/auth/profile` with an authenticated user who has no `username` field returns HTTP 200 with `"username": null` instead of HTTP 500.
    - REF-09: `LogoutButton` handleClick awaits response.json() before calling navigate("/"). If the fetch promise rejects, navigate is not called (existing catch block handles that).
    - REF-10: `frontend/src/App.tsx` contains exactly one line matching the regex `path="/dashboard"`. The second `<Route>` (previously on line 20) is deleted.
    - REF-11: WorkoutLogger renders from `filtered`, not `workouts`. The dead `initialWorkouts` array (lines 21-32) is removed. `query` state still drives the search input (no other behavior change).
    - REF-13: `npx tsc --noEmit` still exits 0 after the workoutlogger.tsx edit (which removes a variable that was already unused, so noUnusedLocals stays happy).
  </behavior>
  <action>
    Apply five surgical edits, one per file. Do not refactor surrounding code, do not change imports, do not rename anything.

    1. `backend/pose_estimation/exercises/pushups.py` — delete lines 82-84 (`self.perceiver.detect(frame)` and the `if not self.verify(): return` block) so `update_reps(self, frame)` begins directly with `h, w, _ = frame.shape`. The `process()` method (line 28) already calls `detect()` then `verify()` before invoking `update_reps`, so removing the redundant calls cannot regress correctness — see RESEARCH.md Pitfall 6 for the call-graph justification.

    2. `backend/app/auth_routes.py` — change line 95 from `'username': current_user.username,` to `'username': getattr(current_user, 'username', None),`. This mirrors the existing pattern on line 128 in the same file's `check_auth` route. Do not modify any other line in this file (the module-level `bcrypt = Bcrypt()` on line 8 is a Plan C concern, not Plan A).

    3. `frontend/src/components/LogoutButton.tsx` — change line 12 from `const data = response.json();` to `const data = await response.json();`. The enclosing arrow function `handleClick` is already `async` (line 7), so the await is legal. Do not introduce a `data` usage; the catch block already handles fetch failures.

    4. `frontend/src/App.tsx` — delete the duplicate `<Route path="/dashboard" element={<Dashboard />} />` (the second occurrence, currently on line 20). Keep the first occurrence on line 16. Verify with `grep -c 'path="/dashboard"' frontend/src/App.tsx` returning exactly 1 after the edit.

    5. `frontend/src/pages/workoutlogger/workoutlogger.tsx` — two edits in the same file: (a) delete the `initialWorkouts` constant on lines 21-32 (CONCERNS.md flags this as dead code — it is never referenced after deletion, `useState<Workout[]>([])` on line 35 is the real initializer); (b) change line 166 from `{workouts.map((w) => (` to `{filtered.map((w) => (`. Do not touch the search input wiring, the modal, or any other JSX.

    REF-13 is confirm-only: after the edits above, run `cd frontend && npx tsc --noEmit` and ensure it still exits 0. No code change is required for REF-13 itself.
  </action>
  <verify>
    <automated>grep -c "self.perceiver.detect" backend/pose_estimation/exercises/pushups.py | awk '{exit ($1==1)?0:1}' && grep -c "getattr(current_user, 'username', None)" backend/app/auth_routes.py | awk '{exit ($1>=1)?0:1}' && grep -c "await response.json" frontend/src/components/LogoutButton.tsx | awk '{exit ($1==1)?0:1}' && [ "$(grep -c 'path="/dashboard"' frontend/src/App.tsx)" = "1" ] && grep -c "filtered.map" frontend/src/pages/workoutlogger/workoutlogger.tsx | awk '{exit ($1>=1)?0:1}' && ! grep -q "initialWorkouts" frontend/src/pages/workoutlogger/workoutlogger.tsx && cd frontend && npx tsc --noEmit</automated>
  </verify>
  <acceptance_criteria>
    - `grep -c "self.perceiver.detect" backend/pose_estimation/exercises/pushups.py` returns exactly 1 (only the call inside process() remains; the one in update_reps is gone)
    - `grep -c "getattr(current_user, 'username', None)" backend/app/auth_routes.py` returns at least 2 (line 95 profile + line 128 check_auth)
    - `grep -c "current_user.username" backend/app/auth_routes.py` returns 0 (no bare attribute access remains)
    - `grep -c "await response.json" frontend/src/components/LogoutButton.tsx` returns exactly 1
    - `grep -c 'path="/dashboard"' frontend/src/App.tsx` returns exactly 1
    - `grep -c "filtered.map" frontend/src/pages/workoutlogger/workoutlogger.tsx` returns at least 1
    - `grep -c "workouts.map" frontend/src/pages/workoutlogger/workoutlogger.tsx` returns 0
    - `grep -c "initialWorkouts" frontend/src/pages/workoutlogger/workoutlogger.tsx` returns 0
    - Command: `cd frontend && npx tsc --noEmit` exits 0
  </acceptance_criteria>
  <done>All five bug fixes are in place; tsc strict compile is clean; no source file has additional changes beyond the lines specified.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 3: Add regression tests for each bug fix</name>
  <files>backend/tests/test_pushups.py, backend/tests/test_auth_routes.py, frontend/src/components/__tests__/LogoutButton.test.tsx, frontend/src/pages/workoutlogger/__tests__/workoutlogger.test.tsx, frontend/src/App.test.tsx</files>
  <read_first>
    - backend/tests/conftest.py (the fixtures created in Task 1 — `app`, `client`, `stub_movenet`)
    - backend/pose_estimation/exercises/pushups.py (post-fix; understand the Pushups constructor signature — needs a perceiver)
    - backend/app/auth_routes.py (post-fix; understand the registration → login → profile flow the test must exercise)
    - frontend/src/components/LogoutButton.tsx (post-fix; uses `useNavigate` from react-router-dom — mock it)
    - frontend/src/pages/workoutlogger/workoutlogger.tsx (post-fix; useEffect calls fetch('/api/mongoget') — mock global.fetch)
    - frontend/src/App.tsx (post-fix; only one /dashboard route should be present)
    - .planning/phases/01-backend-refactor/01-VALIDATION.md (Per-Task Verification Map — these tests are listed as Wave 0 targets)
  </read_first>
  <behavior>
    - REF-07 test: A `Pushups` instance with a Mock perceiver processes a fake frame; the mock's `detect` method is called exactly once across the full `process()` invocation. A second `process()` call on the same instance results in exactly 2 total detect calls (one per process call).
    - REF-08 test: A test client registers a user, logs in, calls GET /api/auth/profile — receives 200 with JSON body containing key `username` whose value is None. The endpoint never raises.
    - REF-09 test: Clicking LogoutButton triggers fetch; the test asserts that `mockNavigate` is NOT called synchronously after the click — it is called only after the awaited `response.json()` promise resolves (use a deferred promise to prove ordering).
    - REF-10 test: A static read of `frontend/src/App.tsx` source contains exactly one occurrence of `path="/dashboard"`.
    - REF-11 test: WorkoutLogger renders with two workouts ("Push Day", "Leg Day"); user types "leg" into the search input; only "Leg Day" remains in the rendered list.
  </behavior>
  <action>
    Write five focused regression tests. Each test must fail if the corresponding bug is re-introduced; each test must pass against the code shipped in Task 2. Tests live alongside the fixtures from Task 1.

    1. `backend/tests/test_pushups.py` — import `Pushups` from `pose_estimation.exercises.pushups`. Create a Mock perceiver whose `detect` returns the perceiver itself (matches real API) and whose `collect` returns `np.array([[0.5, 0.5, 0.9], [0.6, 0.6, 0.9], [0.7, 0.7, 0.9]])` (shape `(3, 3)` — covers the 3-point and 2-point collect calls). Call `Pushups(mock).process(np.zeros((480, 640, 3), dtype=np.uint8))`. Assert `mock.detect.call_count == 1`. Call process again and assert `mock.detect.call_count == 2`.

    2. `backend/tests/test_auth_routes.py` — use the `client` fixture from conftest. POST to `/api/auth/register` with `{"email": "ref08@test.com", "password": "x"}`. Then POST to `/api/auth/login` with the same body. Then GET `/api/auth/profile`. Assert response.status_code == 200, response.get_json() has key `"username"`, value is None. Use a `users_collection.delete_many({'email': 'ref08@test.com'})` teardown (via fixture finalizer or yield) to keep tests idempotent. NOTE: this test exercises a live MongoDB connection — if MONGO_URI is unset in CI, mark with `pytest.skip` rather than failing.

    3. `frontend/src/components/__tests__/LogoutButton.test.tsx` — mock `react-router-dom` so `useNavigate` returns a vi.fn() captured in a variable. Mock `global.fetch` to return a Response-like object whose `.json()` returns a manually-deferred promise. Render `<Logout />`. Click the button. Assert that AFTER the click but BEFORE resolving the deferred promise, `mockNavigate` has zero calls. Resolve the promise (await microtask). Then assert `mockNavigate` was called with `"/"`. This proves the await is actually awaited — not just present syntactically.

    4. `frontend/src/pages/workoutlogger/__tests__/workoutlogger.test.tsx` — mock `global.fetch` so `/api/mongoget` resolves to `{ workouts: [{id:'1', title:'Push Day', exercises:[], date:'2026-01-01'}, {id:'2', title:'Leg Day', exercises:[], date:'2026-01-02'}] }`. Render `<WorkoutLogger />`. Wait for "Push Day" to appear. Type "leg" in the search input (placeholder is "Search"). Assert "Push Day" is no longer in the document and "Leg Day" is. This test will FAIL if line 166 reverts to `workouts.map`.

    5. `frontend/src/App.test.tsx` — `import { readFileSync } from 'fs'`; read `./src/App.tsx`; assert `readFileSync(...).toString().match(/path="\/dashboard"/g)?.length === 1`. This is a static-source regression check — it will fail loudly if the duplicate route comes back.
  </action>
  <verify>
    <automated>cd backend && python -m pytest tests/test_pushups.py -x -q && cd ../frontend && npx vitest run --reporter=basic src/components/__tests__/LogoutButton.test.tsx src/pages/workoutlogger/__tests__/workoutlogger.test.tsx src/App.test.tsx</automated>
  </verify>
  <acceptance_criteria>
    - File exists: `backend/tests/test_pushups.py` contains the literal `def test_update_reps_does_not_call_detect` OR equivalent that asserts `mock.detect.call_count == 1` after one process() call
    - File exists: `backend/tests/test_auth_routes.py` contains literal `def test_profile` and the literal string `"username"`
    - File exists: `frontend/src/components/__tests__/LogoutButton.test.tsx` contains `fireEvent` or `userEvent` and a deferred-promise pattern
    - File exists: `frontend/src/pages/workoutlogger/__tests__/workoutlogger.test.tsx` contains `Leg Day` and `Push Day`
    - File exists: `frontend/src/App.test.tsx` contains `path=\"/dashboard\"`
    - Command: `cd backend && python -m pytest tests/test_pushups.py -x -q` exits 0
    - Command: `cd frontend && npx vitest run --reporter=basic src/components/__tests__/LogoutButton.test.tsx src/pages/workoutlogger/__tests__/workoutlogger.test.tsx src/App.test.tsx` exits 0
    - Command: `cd backend && python -m pytest tests/test_auth_routes.py -x -q` exits 0 OR is skipped (acceptable if MONGO_URI unavailable)
  </acceptance_criteria>
  <done>All five regression tests run green against the Task 2 code; deleting any Task 2 fix and re-running causes the corresponding test to fail.</done>
</task>

</tasks>

<verification>
- `grep -c "self.perceiver.detect" backend/pose_estimation/exercises/pushups.py` == 1
- `grep -c "current_user.username" backend/app/auth_routes.py` == 0
- `grep -c "await response.json" frontend/src/components/LogoutButton.tsx` == 1
- `grep -c 'path="/dashboard"' frontend/src/App.tsx` == 1
- `grep -c "filtered.map" frontend/src/pages/workoutlogger/workoutlogger.tsx` >= 1 AND `grep -c "workouts.map" frontend/src/pages/workoutlogger/workoutlogger.tsx` == 0
- `grep -c "initialWorkouts" frontend/src/pages/workoutlogger/workoutlogger.tsx` == 0
- `cd frontend && npx tsc --noEmit` exits 0
- `cd backend && python -m pytest tests/ -x -q` exits 0
- `cd frontend && npx vitest run` exits 0
- Manual smoke (developer): start `python backend/run.py`, log in via frontend, open Dashboard pushups; reps increment correctly; CPU drops visibly vs pre-fix; click Logout and confirm redirect happens after the network request completes (DevTools Network tab).
</verification>

<success_criteria>
- All six requirements (REF-07, REF-08, REF-09, REF-10, REF-11, REF-13) are demonstrably fixed and covered by an automated regression test.
- Wave 0 test infrastructure is installed and discoverable; subsequent plans can add tests against `backend/tests/` and `frontend/src/**/__tests__/`.
- No service-layer code, no new endpoints, no schema work — Plan A is strictly a bug-fix + test-infra commit.
</success_criteria>

<output>
Create `.planning/phases/01-backend-refactor/01-A-SUMMARY.md` when done. Summary must enumerate which line(s) changed in each of the five edited files and which test files were added.
</output>
