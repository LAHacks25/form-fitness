# Coding Conventions

**Analysis Date:** 2026-05-19

## Naming Patterns

**Files (Frontend):**
- React component files: PascalCase (e.g., `AuthForm.tsx`, `ChatBot.tsx`, `DashBoxes.tsx`)
- Page files: lowercase (e.g., `dashboard.tsx`, `home.tsx`, `login.tsx`, `signup.tsx`, `profile.tsx`)
- CSS files: match their component file casing exactly (e.g., `AuthForm.css`, `dashboard.css`)
- Subdirectory pages: lowercase directory with lowercase file (e.g., `workoutlogger/workoutlogger.tsx`, `video/video.tsx`)

**Files (Backend):**
- Python modules: PascalCase for classes-as-modules (`Perceiver.py`, `Exercise.py`, `Evaluator.py`), lowercase for utility/config modules (`routes.py`, `config.py`, `camera.py`, `angle.py`, `drawer.py`)
- Exercise subclass files: lowercase (`pushups.py`, `legraise.py`, `shoulderpress.py`)

**React Components:**
- Component names: PascalCase functions or arrow functions (e.g., `const AuthForm: React.FC<AuthFormProps>`, `const Chatbot`, `export const NavBar`)
- Inconsistency: most components use `const Name = ()` default export, but `NavBar` uses named export (`export const NavBar`)
- Page components: default exports with lowercase file names

**Variables and State:**
- camelCase throughout (e.g., `isLoggedIn`, `isLoading`, `chatHistory`, `showChatbot`, `exerciseSelected`)
- Boolean state typically prefixed with `is` or `show` (e.g., `isRecording`, `isLoading`, `showModal`)
- Event handlers prefixed with `handle` (e.g., `handleChangeEmail`, `handleFormSubmit`, `handleSubmit`, `handleSelect`, `handleClick`)

**TypeScript Interfaces:**
- PascalCase with `Props` suffix for component prop types (e.g., `AuthFormProps`, `DashBoxesProps`, `VideoFeedProps`, `DataProps`)
- Descriptive names for data shapes (e.g., `ChatMessageType`, `ApiMessage`, `ApiResponse`, `ExerciseEntry`, `Workout`)
- Duplicate interface declarations across files: `ChatMessageType` is defined in both `ChatBot.tsx` and `ChatForm.tsx` and `ChatMessage.tsx`

**Python Classes:**
- PascalCase class names (`Perciever`, `Exercise`, `Pushups`, `LegRaise`, `ShoulderPress`, `Camera`, `User`, `Config`)
- Note: `Perceiver` is misspelled as `Perciever` throughout — `backend/pose_estimation/Perceiver.py`, `backend/camera.py`
- Snake_case for instance attributes and local variables (e.g., `self.smoothingWindow`, `self.formGrade`, `self.bestKps` — note mixed convention with camelCase attribute names)
- Flask Blueprint variable names: lowercase module nouns (`main`, `auth`)

**Python Functions:**
- Snake_case for standalone functions and methods (e.g., `gen_frames`, `create_app`, `load_user`, `check_auth`)
- Flask route handlers use descriptive snake_case names matching their route (e.g., `mongowrite`, `mongoget`, `stop_camera`, `pushup_data_stream`)

**CSS Classes:**
- camelCase (e.g., `dashBoxesContainer`, `startButton`, `stopButton`, `loginContainer`, `workoutTitle`)
- Some kebab-case mixed in (e.g., `show-chatbot`, `bot-message`, `chat-header`, `message-text`)
- No consistent single convention — components use both styles

**Constants:**
- SCREAMING_SNAKE_CASE for module-level constants in Python (`EXERCISE`, `INPUT`) and TypeScript (`EXERCISES`)

## Code Style

**Formatting:**
- No Prettier config detected — formatting is not enforced by tooling
- TypeScript: double quotes for strings in JSX/TSX (consistent)
- Python: no formatter config detected; style appears to be PEP 8 loosely followed

**Linting:**
- Tool: ESLint 9.22 with TypeScript-ESLint and React Hooks plugins
- Config: `frontend/eslint.config.js`
- Rules: `@typescript-eslint/recommended`, `react-hooks/recommended`, `react-refresh/only-export-components` (warn)
- TypeScript strict mode enabled (`"strict": true`) with `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`
- No Python linting config detected (no flake8, pylint, mypy, or ruff configuration files)

## Import Organization

**Frontend Order (observed pattern):**
1. Third-party React imports (`import React`, hooks from `react`)
2. Router imports (`react-router-dom`)
3. Component imports (relative paths, `./` or `../../`)
4. CSS imports (`./ComponentName.css`) — placed last or near top inconsistently
5. Asset imports (images, SVGs)

**Example from `dashboard.tsx`:**
```typescript
import React, { useState, ChangeEvent } from "react";
import { NavBar } from "../components/Navbar";
import DashBoxes from "../components/DashBoxes";
import "./dashboard.css";
```

**Example from `home.tsx`:**
```typescript
import { NavBar } from "../components/Navbar";
import logo from "../assets/logo2.jpg";
import { NavLink } from "react-router-dom";
import { useState, useEffect } from "react";
import Chatbot from "../components/ChatBot";
import "./home.css";
```

CSS imports are not consistently placed (sometimes first, sometimes last). No enforced import ordering rule in ESLint config.

**Path Aliases:**
- None configured. All imports use relative paths.

**Python Import Order:**
- Standard library first, then third-party, then local — loosely followed but not enforced

## Error Handling

**Frontend Patterns:**
- API calls wrapped in try/catch blocks with `console.error()` on the catch branch
- Errors are re-thrown in some cases (`AuthForm.tsx` rethrows after logging) but silently swallowed in others (`LogoutButton.tsx`, `DashBoxes.tsx`)
- `response.ok` checks done before parsing JSON in most fetch calls (e.g., `AuthForm.tsx`, `workoutlogger.tsx`)
- SSE error handling closes the connection on error (`Data.tsx`)
- No user-facing error messages — errors are logged to console only, never shown in UI

**Example (correct pattern in `AuthForm.tsx`):**
```typescript
try {
  const response = await fetch(`/api/auth/register`, { ... });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Registration Failed");
  }
  return data;
} catch (error) {
  console.error("Registration Error:", error);
  throw error;
}
```

**Example (missing await in `LogoutButton.tsx`):**
```typescript
const data = response.json(); // Missing await — returns Promise, not data
```

**Backend Patterns:**
- Flask routes return `jsonify({'error': '...'})` with appropriate HTTP status codes (400, 401, 415)
- No global error handler registered on the Flask app
- Bare `except:` used in `User.get_by_id()` in `backend/app/user_model.py` (catches all exceptions silently)
- `print()` used for debug output in some places (`backend/pose_estimation/Perceiver.py`, `backend/Evaluator.py`)
- `current_app.logger.info()` used in one route (`routes.py`)

## Logging

**Framework:** `console.error()` / `console.log()` (frontend); `print()` + `current_app.logger` (backend)

**Patterns:**
- Frontend: `console.error()` in catch blocks; `console.log()` for debug output sprinkled throughout (e.g., `"API Response:"`, `"Signup Success"`, `"Received data:"`)
- Backend: `print()` for connection status and debug; `current_app.logger.info()` in one route
- No structured logging; no log levels beyond error/info

## Comments

**When to Comment:**
- Inline comments on non-obvious logic (e.g., `// Important for cookies/session`, `// Choose side with higher combined confidence`, `// y * height`)
- File-level docstrings only in `Evaluator.py` (discourages use in production)
- Commented-out code present in `backend/app/__init__.py` (cookie settings) and `backend/app/auth_routes.py` (username field)

**JSDoc/TSDoc:**
- Not used. No JSDoc or TSDoc annotations anywhere in the codebase.

## Function Design

**Size:** Functions are short to medium length (10–50 lines typical). Some components like `workoutlogger.tsx` handle all state and logic in one large component function (~263 lines total).

**Parameters:**
- React components receive typed props via interfaces
- Python class methods use `self` and keyword arguments
- No use of rest params or complex destructuring beyond standard React patterns

**Return Values:**
- React components return JSX
- API fetch handlers return `data` objects or throw
- Python exercise `process()` always returns a dict with `{grade, reps, goodReps, clear}` — consistent shape across all exercise classes

## Module Design

**Exports:**
- Frontend components: one default export per file (with the exception of `NavBar` which uses named export)
- Python: modules export classes or functions directly; `pose_estimation/exercises/__init__.py` and `pose_estimation/__init__.py` exist but contents not verified (likely star imports based on `Evaluator.py` usage)

**Barrel Files:**
- `__init__.py` files present in Python packages but no TypeScript barrel `index.ts` files
- No `index.ts` barrel exports in `src/components/` or `src/pages/`

---

*Convention analysis: 2026-05-19*
