---
phase: 02-security-hardening
plan: 02-03
plan_title: Frontend Auth0 Removal + RequireAuth Route Guard
wave: 3
depends_on:
  - 02-02
requirements_completed:
  - SEC-06
  - SEC-08
key_files_modified:
  - frontend/src/main.tsx
  - frontend/package.json
  - frontend/package-lock.json
  - frontend/src/App.tsx
key_files_created:
  - frontend/src/components/RequireAuth.tsx
  - frontend/src/components/__tests__/RequireAuth.test.tsx
key_decisions:
  - "RequireAuth probes /api/auth/check_auth (non-@login_required endpoint that returns {authenticated: bool} with 200) rather than relying on a 401 from a protected route"
  - "credentials: 'include' is mandatory — without it the session cookie isn't sent and every authenticated user infinite-loops to /login"
  - "<Navigate replace /> (not push) prevents the back button from bouncing into a redirect loop"
  - "loading state returns null — no flash of protected content before redirect"
duration: ~15 minutes
completed: 2026-05-20
---

# Plan 02-03 Summary — Frontend Auth0 Removal + RequireAuth Route Guard

## What shipped

### SEC-06 — Auth0 SDK removal
- `frontend/src/main.tsx`: removed `import { Auth0Provider }` and the `<Auth0Provider domain=... clientId=...>` wrapper; now renders `<BrowserRouter><App /></BrowserRouter>` directly (20 → 11 lines)
- `frontend/package.json`: dropped `"@auth0/auth0-react": "^2.3.0"` from dependencies
- `frontend/package-lock.json`: regenerated via `npm install` — Auth0 + transitive deps removed from the lockfile

### SEC-08 — RequireAuth route guard
- `frontend/src/components/RequireAuth.tsx` (new, 35 lines): wraps protected routes. On mount, `fetch('/api/auth/check_auth', { credentials: 'include' })`; while loading renders `null`; on `{authenticated:false}` or fetch error renders `<Navigate to="/login" state={{from}} replace />`; on `{authenticated:true}` renders children
- `frontend/src/App.tsx`: wraps `/dashboard`, `/workouttracker`, `/profile` in `<RequireAuth>`; `/`, `/login`, `/signup` stay public
- `frontend/src/components/__tests__/RequireAuth.test.tsx` (new): 4 vitest tests — authenticated pass-through, `authenticated:false` redirect, network-error redirect, and the `credentials: 'include'` regression guard

## Acceptance criteria — all green

| Check | Expected | Actual |
|---|---|---|
| `grep -c "@auth0/auth0-react" frontend/package.json` | 0 | 0 |
| `grep -c "@auth0/auth0-react" frontend/package-lock.json` | 0 | 0 |
| `grep -rc "useAuth0\|@auth0/auth0-react\|Auth0Provider" frontend/src/` | 0 | 0 |
| `grep -c "credentials:" frontend/src/components/RequireAuth.tsx` | 1 | 1 |
| `grep -c "Navigate" frontend/src/components/RequireAuth.tsx` | ≥1 | 2 |
| `grep -c "replace" frontend/src/components/RequireAuth.tsx` | ≥1 | 2 |
| `grep -c "<RequireAuth>" frontend/src/App.tsx` | 3 | 3 |
| `grep -c "</RequireAuth>" frontend/src/App.tsx` | 3 | 3 |
| protected routes wrapped (dashboard/workouttracker/profile) | 3 | 3 |
| public routes wrapped (login/signup) | 0 | 0 |
| `npx tsc --noEmit` | exit 0 | exit 0 |
| `npx vitest run` | all pass | 10/10 pass (4 new + 6 existing) |
| `npx vite build` | exit 0 | `✓ built in 589ms` |

## Verification

- **tsc:** `npx tsc --noEmit` exits 0
- **vitest:** `npx vitest run` → 10/10 (RequireAuth 4, App 1, LogoutButton 2, workoutlogger 3)
- **production build:** `npx vite build` succeeds (101 modules, 589ms). Pre-existing CSS warnings (`opactiy` typo in a page CSS) are non-fatal and out of scope — they'll be swept in Phase 4's CSS purge.

### Browser smoke (Task 3 — manual, deferred to user)
```
# Backend + frontend running
cd backend && python run.py            # terminal 1
cd frontend && npm run dev             # terminal 2

# SEC-08 unauthed redirect (incognito window):
#   visit http://localhost:5173/dashboard → should redirect to /login
#   (no flash of dashboard content). Repeat for /profile, /workouttracker.
# SEC-08 authed pass-through:
#   log in (SEC-05 password: 8+ chars, digit, uppercase), then visit
#   /dashboard → renders, check_auth returns 200 {authenticated:true}
# SEC-02 cookie flags (DevTools → Application → Cookies → localhost:5000):
#   session cookie shows HttpOnly checked, SameSite=Lax, Secure unchecked (dev)
# SEC-06: Network tab shows no requests to *.auth0.com
```

## Requirements complete

- **SEC-06:** `@auth0/auth0-react` removed from `package.json`, `package-lock.json`, and all source; `Auth0Provider` wrapper gone from `main.tsx`
- **SEC-08:** `RequireAuth` guards `/dashboard`, `/profile`, `/workouttracker`; uses `/api/auth/check_auth` with `credentials: 'include'`; redirects unauthenticated users to `/login` with `replace`

## Phase 2 complete

All 8 SEC requirements (SEC-01 through SEC-08) are now shipped across the 3 plans.
