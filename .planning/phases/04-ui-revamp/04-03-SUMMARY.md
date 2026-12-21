---
phase: "04-ui-revamp"
plan: "03"
subsystem: "frontend"
tags: ["dashboard", "sse", "mjpeg", "recharts", "framer-motion", "state-machine", "tdd"]
dependency_graph:
  requires:
    - "04-01 (Tailwind v4 + shadcn primitives: badge, tabs, skeleton, button, card)"
    - "04-02 (AppShell, Sidebar — dashboard route is inside the shell)"
  provides:
    - "useExerciseStream hook (SSE → /api/exercise_data_stream → {grade,reps,goodReps})"
    - "RepCounter (text-7xl font-black tabular-nums + framer-motion spring pulse stiffness:400)"
    - "GradeBadge (GOOD→green, BAD→red, else→yellow — binary vocabulary resolved)"
    - "GradeSparkline (recharts axis-free LineChart + Skeleton while empty)"
    - "ExerciseTabs (3-pill shadcn Tabs → POST /api/send_string with literal exercise keys)"
    - "VideoCard (idle/connecting/streaming/error state machine; onError only; Retry + Sonner toast; glassmorphism overlay badge only)"
    - "dashboard.tsx rebuilt as two-column split hero"
  affects:
    - "frontend/src/pages/dashboard.tsx (rebuilt)"
    - "frontend/src/hooks/ (new hook)"
    - "frontend/src/components/dashboard/ (new directory, 5 components + 4 test files)"
tech_stack:
  added:
    - "framer-motion: useAnimationControls + spring pulse (stiffness:400, damping:18)"
    - "recharts: LineChart/Line/ResponsiveContainer (axis-free sparkline)"
    - "sonner: toast.error for VideoCard failure (D-12)"
  patterns:
    - "EventSource gated on active flag — only connects when exercise selected"
    - "MJPEG state machine driven by img.onError only (Pitfall 5 — never use onLoad)"
    - "Cache-busting Retry: new Date() key on img src to force re-request"
    - "Glassmorphism ONLY on video overlay badge (backdrop-blur); all content cards solid bg-zinc-800"
    - "Binary grade vocabulary: GOOD→green, BAD→red, else→yellow defensive fallback"
    - "TDD RED/GREEN cycle for all 4 component test files"
key_files:
  created:
    - "frontend/src/hooks/useExerciseStream.ts"
    - "frontend/src/components/dashboard/RepCounter.tsx"
    - "frontend/src/components/dashboard/RepCounter.test.tsx"
    - "frontend/src/components/dashboard/GradeBadge.tsx"
    - "frontend/src/components/dashboard/GradeBadge.test.tsx"
    - "frontend/src/components/dashboard/GradeSparkline.tsx"
    - "frontend/src/components/dashboard/ExerciseTabs.tsx"
    - "frontend/src/components/dashboard/ExerciseTabs.test.tsx"
    - "frontend/src/components/dashboard/VideoCard.tsx"
    - "frontend/src/components/dashboard/VideoCard.test.tsx"
  modified:
    - "frontend/src/pages/dashboard.tsx (rebuilt as two-column split hero)"
    - "frontend/vitest.config.ts (added @/ resolve alias for test imports)"
decisions:
  - "Grade vocabulary is binary (GOOD/BAD) — verified against pushups.py/legraise.py/shoulderpress.py (OQ-1 resolved); yellow retained as defensive fallback only"
  - "MJPEG state machine uses onError only — Pitfall 5; a healthy MJPEG never fires terminal onLoad"
  - "Glassmorphism confined to overlay grade badge inside VideoCard; all content cards solid bg-zinc-800 (UI-16)"
  - "vitest.config.ts needed @/ resolve alias to match vite.config.ts — added (Rule 1 auto-fix during task)"
  - "VideoCard test queries updated to getByRole('button') to avoid multiple-match on paragraph containing 'Start Camera'"
metrics:
  duration: "~6 minutes"
  completed: "2026-05-21"
  tasks_completed: 2
  tasks_total: 3
  files_created: 10
  files_modified: 2
---

# Phase 04 Plan 03: Dashboard Hero Summary

**One-liner:** Dashboard hero rebuilt from scratch — two-column split with MJPEG VideoCard (idle/connecting/streaming/error), text-7xl spring-pulsing RepCounter, binary GOOD/BAD GradeBadge, axis-free Recharts sparkline, and 3-pill ExerciseTabs POSTing literal exercise keys.

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 (RED) | Failing tests for RepCounter + GradeBadge | 5ee9f13 | RepCounter.test.tsx, GradeBadge.test.tsx |
| 1 (GREEN) | useExerciseStream + RepCounter + GradeBadge + GradeSparkline | e7afc21 | useExerciseStream.ts, RepCounter.tsx, GradeBadge.tsx, GradeSparkline.tsx |
| 2 (RED) | Failing tests for ExerciseTabs + VideoCard | 5937853 | ExerciseTabs.test.tsx, VideoCard.test.tsx |
| 2 (GREEN) | VideoCard + ExerciseTabs + dashboard.tsx rebuild | de5c2ce | VideoCard.tsx, ExerciseTabs.tsx, dashboard.tsx |

## What Was Built

### Task 1: useExerciseStream + RepCounter + GradeBadge + GradeSparkline

**useExerciseStream.ts**
- EventSource subscription to `/api/exercise_data_stream` (verified endpoint — unchanged from Phase 1 rename)
- Gated on `active: boolean` — only opens the connection when an exercise is selected
- Returns `{ data: ExerciseData, connected: boolean }` with `ExerciseData = { grade: string; reps: number; goodReps: number }`
- Closes on cleanup and when `active` becomes false

**RepCounter.tsx**
- `motion.span` with `className="text-7xl font-black tabular-nums text-foreground"` (UI-07)
- `useAnimationControls().start({ scale: [1, 1.18, 1], transition: { type: "spring", stiffness: 400, damping: 18 } })` fires on each `reps` change
- 9 unit tests pass (class assertions + re-render without crash)

**GradeBadge.tsx**
- Binary vocabulary (OQ-1 / A2 resolved): `GOOD`→green, `BAD`→red, else→yellow
- Grade semantic color tokens (green-400/red-400/yellow-400 on dark bg) — NOT `--primary` brand violet (UI-SPEC grade section)
- Defensive yellow fallback for empty string or unexpected values

**GradeSparkline.tsx**
- Raw recharts `LineChart` with `Line` (no XAxis/YAxis/CartesianGrid/Tooltip) — axis-free (UI-08)
- `stroke="var(--primary)"`, `isAnimationActive={false}` — no animation jank on rapid SSE updates
- `Skeleton` shown while `data.length === 0` (D-13)

### Task 2: VideoCard + ExerciseTabs + dashboard.tsx rebuild

**ExerciseTabs.tsx**
- shadcn `Tabs` 3-pill (no `<select>` — UI-09 requirement satisfied)
- Literal values: `"pushups"`, `"legraise"`, `"shoulderpress"` — backend keys on these exact strings
- `onValueChange` → `fetch("/api/send_string", { method:"POST", body: JSON.stringify({message: value}) })` (preserving existing contract)
- Calls `onExerciseSelect(exercise)` callback after POST

**VideoCard.tsx**
- State machine: `idle → connecting → streaming → error` (D-11)
- Idle shows empty-state copy + disabled "Start Camera" button (enabled when exercise selected)
- Connecting: renders `<img src="/api/video_feed?t={cacheKey}">` + skeleton overlay
- Streaming: MJPEG frame shown; Stop button overlay
- Error triggered ONLY by `img.onError` — Pitfall 5 (healthy MJPEG never fires terminal onLoad)
- Error state: generic copy + Retry button + `toast.error("Could not start the camera feed.")` (T-04-ERR)
- Retry: new `cacheKey = Date.now()` → fresh `img.src` with cache-busting param
- Glassmorphism (`backdrop-blur-md bg-black/40`) ONLY on the overlay grade badge (UI-16)
- Card body: solid `bg-zinc-800 rounded-2xl shadow-lg` (UI-16)

**dashboard.tsx** (rebuilt, D-09)
- Two-column split: `grid-cols-1 sm:grid-cols-2` (mobile-first stacking, UI-06)
- Left: `VideoCard` (active when exercise selected, receives `grade` from SSE)
- Right: solid `bg-zinc-800` card — `RepCounter` + `GradeBadge` + `GradeSparkline` fed by `useExerciseStream`
- `ExerciseTabs` above the split — triggers `streamActive=true` + resets grade history
- Grade history accumulated via `useEffect` on `data.reps` changes (up to 30 entries for sparkline)
- No `import "./dashboard.css"` — confirmed removed

## Verification Results

- `npx vitest run src/components/dashboard/` → 22/22 PASS (4 test files)
- `npx tsc --noEmit` → exits 0
- `grep -q "send_string" ExerciseTabs.tsx` → PASS
- `grep -q "video_feed" VideoCard.tsx` → PASS
- `grep -q "exercise_data_stream" useExerciseStream.ts` → PASS
- `grep -q "backdrop-blur" VideoCard.tsx` → PASS (overlay badge only)
- No `import "./dashboard.css"` in dashboard.tsx → CONFIRMED

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] vitest.config.ts missing @/ resolve alias**
- **Found during:** Task 1 (initial test run would fail with path alias errors)
- **Issue:** `vite.config.ts` had `resolve.alias { "@": "./src" }` but `vitest.config.ts` was missing it, causing `@/components/ui/*` imports to fail in tests
- **Fix:** Added `import path from "path"` + `resolve: { alias: { "@": path.resolve(__dirname, "./src") } }` to `vitest.config.ts`
- **Files modified:** `frontend/vitest.config.ts`
- **Commit:** 5ee9f13 (included in RED phase commit)

**2. [Rule 1 - Bug] VideoCard test getByText() matched multiple elements**
- **Found during:** Task 2 GREEN phase (first test run)
- **Issue:** `screen.getByText(/start camera/i)` matched both the paragraph "Pick an exercise and press Start Camera..." AND the "Start Camera" button — RTL threw "Found multiple elements"
- **Fix:** Changed all VideoCard test queries from `getByText(/start camera/i)` to `getByRole("button", { name: /start camera/i })` for unambiguous element selection
- **Files modified:** `frontend/src/components/dashboard/VideoCard.test.tsx`
- **Impact:** None — test intent unchanged; behavior assertions identical

## Known Stubs

None — all components are wired to real data sources:
- `RepCounter`, `GradeBadge`, `GradeSparkline` → receive live data from `useExerciseStream`
- `VideoCard` → real MJPEG `<img>` with real state machine
- `ExerciseTabs` → real POST to `/api/send_string`
- `dashboard.tsx` → assembles all components with real data flow

## Threat Flags

No new threat surface beyond the plan's `<threat_model>`:
- `T-04-ERR` (mitigated): VideoCard error state shows generic copy only; raw error logged to `console.error` not rendered in the DOM
- `T-04-STREAM` (accepted): Retry is user-initiated button click, not an automatic retry loop

## TDD Gate Compliance

1. `test(04-03): add failing tests for RepCounter + GradeBadge (TDD RED)` — commit 5ee9f13 (RED gate for Task 1)
2. `feat(04-03): useExerciseStream hook + RepCounter + GradeBadge + GradeSparkline` — commit e7afc21 (GREEN gate for Task 1)
3. `test(04-03): add failing tests for ExerciseTabs + VideoCard (TDD RED)` — commit 5937853 (RED gate for Task 2)
4. `feat(04-03): VideoCard state machine + ExerciseTabs + assemble dashboard.tsx` — commit de5c2ce (GREEN gate for Task 2)

Both RED and GREEN gates present for both tasks. Refactor phase not needed.

## Self-Check: PASSED

| Item | Status |
|------|--------|
| `frontend/src/hooks/useExerciseStream.ts` | FOUND |
| `frontend/src/components/dashboard/RepCounter.tsx` | FOUND |
| `frontend/src/components/dashboard/GradeBadge.tsx` | FOUND |
| `frontend/src/components/dashboard/GradeSparkline.tsx` | FOUND |
| `frontend/src/components/dashboard/ExerciseTabs.tsx` | FOUND |
| `frontend/src/components/dashboard/VideoCard.tsx` | FOUND |
| `frontend/src/pages/dashboard.tsx` (rebuilt) | FOUND |
| Commit 5ee9f13 (TDD RED Task 1) | FOUND |
| Commit e7afc21 (TDD GREEN Task 1) | FOUND |
| Commit 5937853 (TDD RED Task 2) | FOUND |
| Commit de5c2ce (TDD GREEN Task 2) | FOUND |
| 22/22 tests pass | CONFIRMED |
| tsc --noEmit clean | CONFIRMED |
