# Testing Patterns

**Analysis Date:** 2026-05-19

## Test Framework

**Runner:**
- Not configured. No test framework is installed or configured for either the frontend or backend.
- No `jest.config.*`, `vitest.config.*`, or `pytest.ini` found anywhere in the repository.

**Assertion Library:**
- None.

**Run Commands:**
```bash
# No test commands available
# frontend/package.json has no "test" script
# backend has no test runner configuration
```

## Test File Organization

**Location:**
- No test files exist in the repository.
- No `*.test.ts`, `*.test.tsx`, `*.spec.ts`, `*.spec.tsx` files found under `frontend/src/`.
- No `test_*.py` or `*_test.py` files found under `backend/`.

**Naming:**
- Not applicable — no tests exist.

**Structure:**
```
# No test directories found
# Expected locations if tests were added:
frontend/src/
├── components/
│   └── AuthForm.test.tsx     # co-located unit tests
├── pages/
│   └── dashboard.test.tsx
backend/
└── tests/
    └── test_routes.py
```

## Test Structure

**Suite Organization:**
- Not established. No existing test patterns to reference.

**Patterns:**
- None observed.

## Mocking

**Framework:**
- None configured.

**What to Mock (recommended for this codebase):**
- `fetch` calls in frontend components (`AuthForm.tsx`, `Navbar.tsx`, `DashBoxes.tsx`, `workoutlogger.tsx`, `profile.tsx`)
- `EventSource` in `Data.tsx` (SSE stream)
- `import.meta.env.VITE_GEMINI_API_URL` in `ChatBot.tsx`
- Flask `current_app.mongo_client` in backend route tests
- `flask_login.current_user` in protected routes (`routes.py`, `auth_routes.py`)
- `Camera` and `Perciever` classes in `camera.py` route tests (heavy ML/CV dependencies)

**What NOT to Mock:**
- Pure utility functions like `backend/pose_estimation/utils/angle.py` `angle()` — test directly with numpy arrays
- TypeScript type interfaces — these are compile-time only

## Fixtures and Factories

**Test Data:**
- No fixtures or factories exist.

**Location:**
- No `fixtures/`, `factories/`, or `conftest.py` found.

**Recommended fixture shapes based on observed data models:**
```python
# Python fixture for a user document
user_doc = {
    '_id': ObjectId(),
    'email': 'test@example.com',
    'password': '<bcrypt_hash>',
    'workouts': {}
}

# Python fixture for a workout
workout = {
    '_id': ObjectId(),
    'title': 'Test Workout',
    'date': '2026-05-19',
    'exercises': [
        {'exercise': 'Push Up', 'sets': 3, 'reps': 10}
    ]
}
```

```typescript
// TypeScript fixture for ChatMessageType
const mockMessage: ChatMessageType = { role: "user", text: "Hello" };

// TypeScript fixture for Workout
const mockWorkout: Workout = {
  id: "abc-123",
  title: "Test Workout",
  exercises: [{ exercise: "Push Up", sets: 3, reps: 10 }],
  date: "2026-05-19",
};
```

## Coverage

**Requirements:** None enforced. No coverage thresholds configured.

**View Coverage:**
```bash
# Not available — no test framework installed
# If vitest were added to frontend:
# npx vitest run --coverage

# If pytest were added to backend:
# pytest --cov=app --cov=pose_estimation
```

## Test Types

**Unit Tests:**
- None exist. High-value targets would be:
  - `backend/pose_estimation/utils/angle.py` `angle()` function — pure math, easily testable
  - `backend/pose_estimation/exercises/pushups.py` `verify()` and `grade()` — need mocked `Perciever`
  - `backend/app/user_model.py` `User.get_by_id()` and `User.get_by_email()` — need mocked mongo collection
  - Frontend `AuthForm.tsx` form submission and error states

**Integration Tests:**
- None exist. High-value targets would be:
  - `backend/app/auth_routes.py` register/login/logout flow with an in-memory MongoDB
  - `backend/app/routes.py` `/api/mongowrite` and `/api/mongoget` with a seeded test database

**E2E Tests:**
- Not used. No Playwright, Cypress, or similar tool detected.

## Common Patterns

**Async Testing:**
```typescript
// Recommended pattern if vitest/jest were added:
it("submits login form", async () => {
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ message: "Login successful" }),
  });
  // render and interact...
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"));
});
```

**Error Testing:**
```typescript
// Recommended pattern:
it("shows error on failed registration", async () => {
  global.fetch = vi.fn().mockResolvedValue({
    ok: false,
    json: async () => ({ error: "Email already registered" }),
  });
  // render and interact...
  // Currently no UI error display exists — this is also a gap
});
```

**Python route testing pattern (Flask test client):**
```python
def test_login_invalid_credentials(client):
    response = client.post("/api/auth/login",
        json={"email": "bad@example.com", "password": "wrong"},
        content_type="application/json"
    )
    assert response.status_code == 401
    assert response.get_json()["error"] == "Invalid email or password"
```

## Test Gap Summary

The codebase has zero test coverage. Critical untested areas in priority order:

1. **Auth routes** (`backend/app/auth_routes.py`) — registration, login, session management. Risk: regressions in authentication would be invisible.
2. **Main API routes** (`backend/app/routes.py`) — MongoDB read/write, camera control, SSE stream. Risk: data persistence bugs.
3. **Exercise logic** (`backend/pose_estimation/exercises/`) — rep counting, form grading thresholds. Risk: silent breakage of core product feature.
4. **Frontend form components** (`frontend/src/components/AuthForm.tsx`) — input validation, API submission, navigation. Risk: login/signup regressions.
5. **Angle utility** (`backend/pose_estimation/utils/angle.py`) — pure function, lowest cost to test, highest confidence return.

---

*Testing analysis: 2026-05-19*
