---
phase: "04-ui-revamp"
plan: "04"
subsystem: "frontend"
tags: ["workout-logger", "auth-forms", "profile", "home", "shadcn", "table", "dialog", "alert-dialog", "skeleton", "card", "tdd", "ref-11"]
dependency_graph:
  requires:
    - "04-01 (shadcn primitives: table, dialog, alert-dialog, skeleton, card, input, label, button)"
    - "04-02 (AppShell — pages render inside it; no per-page Navbar import)"
  provides:
    - "Workout Logger rebuilt: Table + Dialog (add/edit) + AlertDialog (delete) + Input search + Skeleton loading + empty state + save-failure toast"
    - "Login + Signup: centered shadcn Card forms with inline validation and generic failure copy (T-04-V7)"
    - "Profile: Card grid + Avatar + Skeleton stat cards; both fetch contracts preserved"
    - "Home: hero + feature Cards; check_auth Get-Started gate preserved"
    - "AuthForm.tsx + Carousel.tsx deleted (D-08/D-10)"
    - "REF-11 regression guard: workoutlogger.test.tsx extended with filter + empty-state tests"
    - "profile.test.tsx: Skeleton-to-Cards loading behavior asserted"
  affects:
    - "frontend/src/pages/workoutlogger/workoutlogger.tsx"
    - "frontend/src/pages/login.tsx"
    - "frontend/src/pages/signup.tsx"
    - "frontend/src/pages/profile.tsx"
    - "frontend/src/pages/home.tsx"
    - "frontend/src/pages/workoutlogger/__tests__/workoutlogger.test.tsx"
    - "frontend/src/pages/__tests__/profile.test.tsx"
tech_stack:
  added: []
  patterns:
    - "shadcn Table with Skeleton loading rows + empty state (D-13)"
    - "shadcn Dialog for add/edit + AlertDialog for delete confirm (UI-10)"
    - "sonner toast on save failure (UI-14)"
    - "REF-11 preserved: filtered.map always — never workouts.map"
    - "Inline auth fetch (credentials:include) replacing deleted AuthForm.tsx"
    - "T-04-V7: generic error copy in UI; raw data.error only console.error'd"
    - "Profile normalized api/mongoget → /api/mongoget (relative path bug fixed)"
    - "Centered Card form pattern for Login/Signup (UI-11)"
    - "Card grid with Skeleton stat cards for Profile (UI-12, D-13)"
    - "Hero + feature Cards for Home (UI-13); no Carousel (D-08)"
key_files:
  created:
    - "frontend/src/pages/__tests__/profile.test.tsx"
  modified:
    - "frontend/src/pages/workoutlogger/workoutlogger.tsx (full rebuild)"
    - "frontend/src/pages/workoutlogger/__tests__/workoutlogger.test.tsx (extended)"
    - "frontend/src/pages/login.tsx (full rebuild)"
    - "frontend/src/pages/signup.tsx (full rebuild)"
    - "frontend/src/pages/profile.tsx (full rebuild)"
    - "frontend/src/pages/home.tsx (full rebuild)"
  deleted:
    - "frontend/src/components/AuthForm.tsx (D-10)"
    - "frontend/src/components/Carousel.tsx (D-08)"
decisions:
  - "REF-11 preserved: workoutlogger.tsx renders from filtered.map; never workouts.map — regression-guarded by extended test"
  - "T-04-V7: generic 'Incorrect email or password.' shown in UI on auth failure; raw data.error only console.error'd"
  - "Profile normalizes /api/mongoget (was relative 'api/mongoget' — auto-fixed Rule 1 bug)"
  - "AuthForm fetch logic inlined into centered Card forms — AuthForm.tsx deleted (D-10)"
  - "Home: get-started-target = /dashboard if authenticated, else /signup (check_auth gate preserved)"
  - "Profile drops inline Logout (now in sidebar footer per plan 02)"
  - "Skeleton data-slot='skeleton' attribute for test selection"
metrics:
  duration: "~20 minutes"
  completed: "2026-05-20"
  tasks_completed: 2
  tasks_total: 3
  files_created: 1
  files_modified: 6
  files_deleted: 2
---

# Phase 04 Plan 04: Remaining Pages Rebuild Summary

**One-liner:** Workout Logger rebuilt with shadcn Table/Dialog/AlertDialog/Skeleton (REF-11 filter preserved, empty state, save-failure toast); Login/Signup rebuilt as centered Card forms with inline validation + generic error copy; Profile as Card grid with Skeleton loading; Home as hero + feature Cards; AuthForm.tsx + Carousel.tsx deleted.

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 (RED) | WorkoutLogger test extension (filter + empty state) | 9b12320 | workoutlogger.test.tsx |
| 1 (GREEN) | Rebuild WorkoutLogger — Table + Dialog + AlertDialog + Skeleton | 783d564 | workoutlogger.tsx |
| 2 (RED) | Profile Skeleton-to-Cards failing tests | 41a0677 | profile.test.tsx |
| 2 (GREEN) | Rebuild Login/Signup/Profile/Home + delete AuthForm + Carousel | cd632ed | login.tsx, signup.tsx, profile.tsx, home.tsx, AuthForm.tsx(del), Carousel.tsx(del) |

## What Was Built

### Task 1: Workout Logger Rebuild (Table + Dialog + AlertDialog + Skeleton)

**Problem solved:** The existing `workoutlogger.tsx` imported the deleted `WorkoutLogger.css` and the deleted `Navbar` component, causing the test suite to fail with "Failed to resolve import" at build time.

**Implementation:**
- Removed `import "./WorkoutLogger.css"` and `import { NavBar } from "../../components/Navbar"` (both deleted in plan 01/02)
- Replaced hand-rolled list/modal markup with shadcn `Table` (rows from `filtered.map` — REF-11 preserved), `Dialog` (add workout), `AlertDialog` (delete confirm)
- `Input` search bar with placeholder "Search workouts..." above the table; `filtered.map` is the only row renderer
- `Skeleton` rows (4×, D-13) render while `isLoading=true`
- Empty state: "No workouts logged yet" / "Log your first session..." copy (UI-SPEC) when `filtered.length === 0`
- AlertDialog copy: title "Delete this workout?", body "This permanently removes the entry from your log. This can't be undone.", confirm "Delete" (destructive), cancel "Cancel"
- `toast()` on save failure: "Couldn't save your workout. Please try again." (UI-14)
- All fetch contracts preserved: `GET /api/mongoget` + `POST /api/mongowrite` with `credentials: "include"`

**REF-11 guard:** `const filtered = workouts.filter(...)` → rows from `filtered.map(...)` only. `workouts.map(` never appears in executable code. Extended test confirms filter behavior (5 tests total, all pass).

### Task 2: Login + Signup + Profile + Home + Deletions

**Login (`login.tsx`):** Centered shadcn `Card` form with `Input`/`Label`. Client-side validation: "Enter a valid email." and "Password must be at least 8 characters." (inline, UX only — backend is the security boundary, T-04-CLIENTVAL). On submit: `POST /api/auth/login` with `credentials: "include"`; on `!response.ok` shows "Incorrect email or password." (T-04-V7, raw error only console.error'd); on success `navigate("/")`.

**Signup (`signup.tsx`):** Same pattern with `POST /api/auth/register`. `signingUp` branching preserved (separate pages, each with the correct endpoint). Same generic error copy.

**Profile (`profile.tsx`):** Card grid + Avatar. Two fetches: `GET /api/auth/profile → { email }` and `GET /api/mongoget → { workouts }` (path normalized from relative `"api/mongoget"` to `/api/mongoget`). `totalReps = sum(exercise.sets * exercise.reps)`. Skeleton stat cards render while `isLoading`. Inline `<Logout />` removed (sidebar footer per plan 02). Three stat Cards: Total Workouts, Total Reps, Account email.

**Home (`home.tsx`):** Hero section (`text-5xl font-black FORM FITNESS`) + three feature `Card`s (Live Form Coaching, Workout Logging, Coach Blaze AI). `check_auth` gate preserved: Get Started routes to `/dashboard` if `data.authenticated`, else `/signup`. No Carousel import. Home renders outside the sidebar shell.

**Deletions:** `AuthForm.tsx` and `Carousel.tsx` removed (D-08/D-10). No remaining imports of either file anywhere in `src/`.

## Verification Results

- `npx vitest run` → **10/10 test files, 38/38 tests PASS** (including the previously-failing workoutlogger suite)
- `npx tsc --noEmit` → exits 0 (clean)
- `grep -q "filtered"` in workoutlogger.tsx → PASS
- `grep -q "workouts.map("` in workoutlogger.tsx → no match (PASS — REF-11 intact)
- `test ! -f src/components/AuthForm.tsx` → PASS
- `test ! -f src/components/Carousel.tsx` → PASS
- `grep -q "auth/login"` in login.tsx → PASS
- `grep -q "auth/register"` in signup.tsx → PASS
- `grep -q "check_auth"` in home.tsx → PASS
- No `import "./*.css"` on any rebuilt page → PASS

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Profile used relative path "api/mongoget" instead of "/api/mongoget"**
- **Found during:** Task 2 (reading profile.tsx before rebuild)
- **Issue:** Line 34 of original `profile.tsx` fetched `"api/mongoget"` (no leading slash) — in the browser this resolves relative to the current URL, causing 404 on all pages except root
- **Fix:** Normalized to `/api/mongoget` in the rebuilt profile.tsx
- **Files modified:** `frontend/src/pages/profile.tsx`
- **Commit:** cd632ed

**2. [Rule 1 - Bug] profile.test.tsx used `getByText` for email that appears twice**
- **Found during:** Task 2 (GREEN phase, first test run)
- **Issue:** Profile renders the email in both the avatar header section and the Account stat card, causing `getByText` to throw "Found multiple elements"
- **Fix:** Changed test assertion to `getAllByText` with `length > 0`
- **Files modified:** `frontend/src/pages/__tests__/profile.test.tsx`
- **Commit:** cd632ed

## Known Stubs

None — all pages render real data from API fetches. The auth forms inline validation is intentional UX (T-04-CLIENTVAL — backend is the security boundary).

## Threat Flags

None found. All new fetch calls use `credentials: "include"` (T-04-COOKIE). Error display is generic copy only, no backend trace leaked (T-04-V7). Inline validation is UX only (T-04-CLIENTVAL — backend pydantic enforces server-side).

## TDD Gate Compliance

1. `test(04-04): add failing WorkoutLogger tests — filter + empty state (RED)` — commit 9b12320 (RED gate, Task 1)
2. `feat(04-04): rebuild WorkoutLogger — Table+Dialog+AlertDialog+Skeleton, filter REF-11 preserved (GREEN)` — commit 783d564 (GREEN gate, Task 1)
3. `test(04-04): add failing Profile Skeleton-to-Cards tests (RED)` — commit 41a0677 (RED gate, Task 2)
4. `feat(04-04): rebuild Login/Signup/Profile/Home + delete AuthForm + Carousel (GREEN)` — commit cd632ed (GREEN gate, Task 2)

Both RED and GREEN gates present for both tasks. Refactor phase not needed.

## Self-Check: PASSED

| Item | Status |
|------|--------|
| `frontend/src/pages/workoutlogger/workoutlogger.tsx` | FOUND |
| `frontend/src/pages/login.tsx` | FOUND |
| `frontend/src/pages/signup.tsx` | FOUND |
| `frontend/src/pages/profile.tsx` | FOUND |
| `frontend/src/pages/home.tsx` | FOUND |
| `frontend/src/pages/__tests__/profile.test.tsx` | FOUND |
| `frontend/src/pages/workoutlogger/__tests__/workoutlogger.test.tsx` | FOUND |
| `frontend/src/components/AuthForm.tsx` | DELETED (PASS) |
| `frontend/src/components/Carousel.tsx` | DELETED (PASS) |
| Commit 9b12320 (TDD RED Task 1) | FOUND |
| Commit 783d564 (TDD GREEN Task 1) | FOUND |
| Commit 41a0677 (TDD RED Task 2) | FOUND |
| Commit cd632ed (TDD GREEN Task 2) | FOUND |
| `npx tsc --noEmit` | CLEAN |
| `npx vitest run` | 38/38 PASS |
