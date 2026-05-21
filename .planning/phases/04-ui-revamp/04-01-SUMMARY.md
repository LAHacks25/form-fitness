---
phase: "04-ui-revamp"
plan: "01"
subsystem: "frontend"
tags: ["tailwind-v4", "shadcn", "theming", "oklch", "fouc", "dark-mode", "foundation"]
dependency_graph:
  requires: []
  provides:
    - "Tailwind v4 @tailwindcss/vite configured with @/ alias"
    - "shadcn primitives: sidebar, card, badge, tabs, table, dialog, alert-dialog, skeleton, sheet, dropdown-menu, avatar, scroll-area, sonner, input, label, button, separator, tooltip"
    - "OKLCH brand tokens in index.css (--primary violet, --accent-teal, --accent-red)"
    - "FOUC-prevention inline script in index.html (dark-first before React mounts)"
    - "Dark-only ThemeProvider + Sonner Toaster mounted in main.tsx"
    - "All 18 legacy CSS files deleted"
    - "src/lib/utils.ts with cn() helper"
    - "src/components/theme-provider.tsx with useTheme() hook"
  affects:
    - "frontend/src (all pages and components)"
tech_stack:
  added:
    - "tailwindcss@^4.3.0 (CSS-first, @tailwindcss/vite plugin)"
    - "@tailwindcss/vite@^4.3.0"
    - "tw-animate-css (pulled by shadcn init)"
    - "shadcn@4.7.0 (CLI + generated primitives)"
    - "framer-motion@^12.x"
    - "recharts@^3.x"
    - "sonner@^2.x"
    - "@types/node (dev, for path.resolve in vite.config)"
    - "@testing-library/dom (dev, missing dep auto-fixed)"
    - "class-variance-authority, clsx, tailwind-merge, lucide-react (shadcn deps)"
  patterns:
    - "Tailwind v4 CSS-first config (@theme inline block, no tailwind.config.js tokens)"
    - "OKLCH dark-only token block in :root,.dark (same block — D-14)"
    - "FOUC inline <script> in <head> before module script (static literals only — T-04-IH)"
    - "Dark-only ThemeProvider pattern (defaultTheme=dark, clearStorage→still dark)"
    - "TDD RED/GREEN cycle for ThemeProvider"
key_files:
  created:
    - "frontend/src/components/theme-provider.tsx"
    - "frontend/src/components/theme-provider.test.tsx"
    - "frontend/src/lib/utils.ts"
    - "frontend/src/components/ui/* (18 shadcn primitives)"
    - "frontend/src/hooks/use-mobile.ts"
    - "frontend/components.json"
  modified:
    - "frontend/vite.config.ts (added tailwindcss() plugin + resolve.alias @→./src)"
    - "frontend/tsconfig.json (added baseUrl + paths @/*)"
    - "frontend/tsconfig.app.json (added baseUrl + paths @/*)"
    - "frontend/package.json (added overrides react-is + new deps)"
    - "frontend/src/index.css (replaced with @import tailwindcss + OKLCH tokens)"
    - "frontend/index.html (FOUC script + removed Google Fonts)"
    - "frontend/src/main.tsx (ThemeProvider + Toaster)"
    - "frontend/src/App.tsx (removed import App.css + globals.css)"
    - "frontend/src/test/setup.ts (added EventSource, matchMedia, ResizeObserver polyfills)"
decisions:
  - "dark-only ThemeProvider: always applies dark class regardless of stored value (D-14)"
  - "react-is override ^19.0.0 added before recharts install to prevent ERESOLVE (Pitfall 2)"
  - "shadcn run with --defaults flag after pre-seeding index.css + tsconfig aliases (shadcn init requires both to pass validation)"
  - "named --accent-teal and --accent-red tokens (NOT overwriting shadcn generic --accent)"
  - "--ring = violet primary (matches UI-04 focus ring requirement)"
  - "Google Fonts removed; system-font stack is the new default (UI-SPEC)"
  - "All 18 legacy CSS files deleted in same commit as index.css replacement (hard constraint UI-02, Success Criterion 2)"
metrics:
  duration: "~25 minutes"
  completed: "2026-05-20"
  tasks_completed: 2
  tasks_total: 3
  files_created: 22
  files_modified: 9
  files_deleted: 18
---

# Phase 04 Plan 01: Tailwind v4 + shadcn Foundation Summary

**One-liner:** Tailwind v4 CSS-first config with OKLCH brand tokens (violet/teal/red), FOUC-prevention inline script, dark-only ThemeProvider, Sonner Toaster, and deletion of all 18 legacy CSS files in a single atomic commit.

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 | Install Tailwind v4 + shadcn + alias + polyfill | d1e7ccd | vite.config.ts, tsconfig*.json, package.json, src/lib/utils.ts, src/components/ui/*, src/test/setup.ts |
| 2 (RED) | Failing ThemeProvider tests | a83069f | src/components/theme-provider.test.tsx |
| 2 (GREEN) | OKLCH tokens + FOUC + ThemeProvider + delete CSS | 576f27f | src/index.css, index.html, src/main.tsx, src/components/theme-provider.tsx, 18 deleted CSS files |

## What Was Built

### Task 1: Tailwind v4 + shadcn + alias + polyfills

- Added `@tailwindcss/vite` plugin and `resolve.alias { "@": "./src" }` to `vite.config.ts` (keeping the existing `/api` Flask proxy verbatim)
- Added `"baseUrl": "."` and `"paths": { "@/*": ["./src/*"] }` to BOTH `tsconfig.json` AND `tsconfig.app.json`
- Added `"overrides": { "react-is": "^19.0.0" }` to `package.json` before installing recharts (Pitfall 2 — React 19 peer dep fix)
- Installed `tailwindcss`, `@tailwindcss/vite`, `@types/node`, `framer-motion`, `recharts`, `sonner` with `--legacy-peer-deps`
- Ran `npx shadcn@4.7.0 init --defaults` after pre-seeding `index.css` and tsconfig aliases (shadcn init validates both before running)
- Added 18 shadcn primitives via `npx shadcn@4.7.0 add sidebar card badge tabs table dialog alert-dialog skeleton sheet dropdown-menu avatar scroll-area sonner input label button separator tooltip`
- Added `EventSource`, `window.matchMedia`, and `ResizeObserver` polyfills to `src/test/setup.ts` (jsdom lacks these; recharts needs ResizeObserver)

### Task 2: OKLCH tokens, FOUC script, ThemeProvider, Toaster + delete ALL legacy CSS

**TDD cycle:**
- RED: wrote `theme-provider.test.tsx` with two behavior tests (no-stored-theme adds dark class; clearing localStorage still dark) — committed as failing test
- GREEN: implemented `theme-provider.tsx` as dark-only ThemeProvider; both tests pass

**index.css:** Replaced with:
- `@import "tailwindcss"` + `@import "tw-animate-css"`
- `@custom-variant dark (&:is(.dark *));`
- `:root, .dark` token block (identical — dark-only per D-14) with OKLCH values:
  - `--primary: oklch(0.5279 0.2470 287.06)` (violet `#6c3bee`)
  - `--accent-teal: oklch(0.3805 0.0328 198.83)` (`#2d4849`)
  - `--accent-red: oklch(0.4402 0.0905 21.43)` (`#7D3C3C`)
  - `--background: oklch(0.18 0 0)`, `--card: oklch(0.21 0 0)`, `--foreground: oklch(0.985 0 0)`
  - `--ring` = violet primary; `--destructive` = accent-red
- `@theme inline` block exposing all tokens as Tailwind color utilities including `--color-accent-teal` and `--color-accent-red`

**index.html:**
- Added FOUC inline `<script>` in `<head>` (before module script): reads `localStorage["vite-ui-theme"]` with `"dark"` fallback; toggles `.dark` unless value is `"light"`; wrapped in try/catch defaulting to add dark (T-04-IH: static literals only)
- Removed all 3 Google Font `<link>` tags (system-font stack is the new default)

**main.tsx:** Wrapped `<App>` with `<ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">` and mounted `<Toaster />` (sonner) at root

**CSS deletion (Success Criterion 2 / UI-02):** All 18 legacy CSS files deleted in same commit:
- 6 page CSS: `pages/dashboard.css`, `pages/home.css`, `pages/login.css`, `pages/signup.css`, `pages/profile.css`, `pages/workoutlogger/workoutlogger.css`
- 10 component CSS: `AuthForm.css`, `Carousel.css`, `ChatBot.css`, `DashBoxes.css`, `Data.css`, `Image.css`, `LogoutButton.css`, `Navbar.css`, `SideBar.css`, `VideoFile.css`
- Root CSS: `App.css`, `globals.css` (also removed their imports from `App.tsx`)

## Verification Results

- `find frontend/src/pages -name "*.css"` → 0 results
- `grep -q '@import "tailwindcss"' frontend/src/index.css` → PASS
- `grep -q '\-\-primary' frontend/src/index.css` → PASS
- `grep -q '\-\-accent-teal' frontend/src/index.css` → PASS
- `grep -q '\-\-accent-red' frontend/src/index.css` → PASS
- `grep -q 'vite-ui-theme' frontend/index.html` → PASS
- Google Fonts `<link>` tags → REMOVED
- `npx vitest run src/components/theme-provider.test.tsx` → 2/2 PASS
- `npx tsc --noEmit` → exits 0
- `frontend/src/main.tsx` contains `<ThemeProvider` and `<Toaster` → PASS

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] shadcn init needed pre-seeded index.css and alias config**
- **Found during:** Task 1
- **Issue:** Running `npx shadcn@latest init --defaults` on a fresh Vite project without a Tailwind CSS entry or path aliases fails with "No Tailwind CSS configuration found" and "Could not find valid path aliases"
- **Fix:** Pre-seeded `index.css` with `@import "tailwindcss";` and added `@/*` paths to both tsconfig files before running shadcn init. shadcn init then ran cleanly and overrode index.css with its full default content (which was then replaced with our custom OKLCH token block in Task 2)
- **Files modified:** `frontend/src/index.css`, `frontend/tsconfig.json`, `frontend/tsconfig.app.json`, `frontend/vite.config.ts`
- **Impact:** None — the sequence still satisfies all acceptance criteria

**2. [Rule 3 - Blocking] Missing @testing-library/dom caused test runner failure**
- **Found during:** Task 2 (GREEN phase, first test run)
- **Issue:** `@testing-library/react` 16.3.0 requires `@testing-library/dom` as a peer dependency; it was not installed
- **Fix:** `npm install -D @testing-library/dom --legacy-peer-deps`
- **Files modified:** `frontend/package.json`, `frontend/package-lock.json`
- **Impact:** Tests now run correctly

## Known Stubs

None — this plan only establishes the foundation (CSS tokens, ThemeProvider, shadcn primitives). No data rendering or UI stubs introduced.

## Threat Flags

| Flag | File | Description |
|------|------|-------------|
| T-04-IH (mitigated) | frontend/index.html | FOUC inline script — verified: static literals only, no interpolated/untrusted data; reads only localStorage["vite-ui-theme"] with hardcoded "dark" fallback |

## TDD Gate Compliance

1. `test(04-01): add failing ThemeProvider dark-only tests (RED)` — commit a83069f (RED gate)
2. `feat(04-01): OKLCH tokens + FOUC script + ThemeProvider + delete ALL legacy CSS (UI-02)` — commit 576f27f (GREEN gate, includes implementation)

Both RED and GREEN gates present in git log. Refactor phase not needed (clean implementation on first pass).

## Self-Check: PASSED

| Item | Status |
|------|--------|
| `frontend/src/lib/utils.ts` | FOUND |
| `frontend/src/components/theme-provider.tsx` | FOUND |
| `frontend/src/index.css` | FOUND |
| `frontend/index.html` | FOUND |
| `frontend/src/main.tsx` | FOUND |
| Commit d1e7ccd (Task 1) | FOUND |
| Commit a83069f (TDD RED) | FOUND |
| Commit 576f27f (Task 2 GREEN + CSS deletion) | FOUND |
