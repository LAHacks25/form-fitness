---
phase: 05-browser-based-camera-capture
plan: "02"
subsystem: frontend
tags:
  - websocket
  - camera
  - getUserMedia
  - skeleton-overlay
  - react
  - state-machine
dependency_graph:
  requires:
    - Plan 05-01 (backend /api/pose WS endpoint — defines the JSON reply contract consumed here)
  provides:
    - VideoCard: single WS owner, getUserMedia capture, canvas encode, skeleton overlay, 6-state machine
    - useWorkoutSession: cumulative rep accumulator fed by VideoCard onMetrics
    - dashboard.tsx: rewired to WS session; cumulativeReps drives RepCounter
    - ExerciseTabs.tsx: /api/send_string POST removed (D-02)
  affects:
    - frontend/src/components/dashboard/VideoCard.tsx (full rewrite)
    - frontend/src/hooks/useWorkoutSession.ts (new)
    - frontend/src/hooks/useExerciseStream.ts (deleted)
    - frontend/src/pages/dashboard.tsx (rewired)
    - frontend/src/components/dashboard/ExerciseTabs.tsx (POST removed)
    - frontend/src/test/setup.ts (MockWebSocket added)
    - frontend/src/components/dashboard/VideoCard.test.tsx (full rewrite)
    - frontend/src/hooks/useWorkoutSession.test.ts (new)
    - frontend/src/components/dashboard/ExerciseTabs.test.tsx (updated for D-02)
tech_stack:
  added: []
  patterns:
    - getUserMedia + canvas.toBlob for browser JPEG capture
    - 8-byte LE frame-id binary WS frame header (D-09)
    - MAX_IN_FLIGHT=2 backpressure drop-oldest (D-10)
    - Padding-aware skeleton overlay (padX/padY undoes MoveNet 192-square resize_with_pad)
    - Exponential backoff reconnect [500,1000,2000,4000,8000ms]
    - Client-owned cumulative rep delta accumulation (D-06)
key_files:
  created:
    - frontend/src/hooks/useWorkoutSession.ts
    - frontend/src/hooks/useWorkoutSession.test.ts
  modified:
    - frontend/src/components/dashboard/VideoCard.tsx
    - frontend/src/components/dashboard/VideoCard.test.tsx
    - frontend/src/hooks/useExerciseStream.ts (deleted)
    - frontend/src/pages/dashboard.tsx
    - frontend/src/components/dashboard/ExerciseTabs.tsx
    - frontend/src/components/dashboard/ExerciseTabs.test.tsx
    - frontend/src/test/setup.ts
decisions:
  - id: single-ws-owner
    summary: "VideoCard is the SINGLE WebSocket owner (locked — resolves Open Question 3)"
    rationale: "One WS constructor call site in VideoCard.tsx; useWorkoutSession.ts has zero. Eliminates duplicate connections."
  - id: cumulative-rep-delta-math
    summary: "D-06 delta math: server reps are per-connection; client tracks prevConnectionRepsRef and adds max(0, serverReps - prevReps) to cumulativeRepsRef on each connected=true frame. prevReps resets to 0 on reconnect boundary (wasConnected false→true transition)."
    rationale: "Server resets to 0 on each new WS connection; client must accumulate deltas across reconnects."
  - id: workout-session-not-ws-owner
    summary: "useWorkoutSession ingests metrics via ingestMetrics() callback; it does NOT open a WebSocket"
    rationale: "Locked per plan. Avoids dual-WS ownership. VideoCard fires onMetrics; dashboard wires it to session.ingestMetrics."
metrics:
  duration_minutes: 7
  completed_date: "2026-05-27"
  tasks_completed: 3
  tasks_total: 3
  files_created: 2
  files_modified: 7
  files_deleted: 1
  tests_before: 38
  tests_after: 42
---

# Phase 5 Plan 02: Frontend WS Rewrite Summary

Browser getUserMedia + canvas + WebSocket design replacing MJPEG `<img>` + SSE `EventSource`. VideoCard captures webcam via getUserMedia, encodes frames as JPEG on a canvas, ships them over `/api/pose` WS with 8-byte LE frame-id, draws the server-returned skeleton overlay, and drives a 6-state machine. useWorkoutSession accumulates cumulative reps across WS reconnects. ExerciseTabs no longer POSTs to the deleted `/api/send_string` endpoint.

## Tasks Completed

| Task | Description | Commit | Files |
|------|-------------|--------|-------|
| 1 | WebSocket mock + rewrite VideoCard test + new useWorkoutSession test | fe7b2a0 | setup.ts, VideoCard.test.tsx, useWorkoutSession.test.ts |
| 2 | Rewrite VideoCard with getUserMedia + canvas + WS + skeleton overlay (6-state machine) | 1abc31d | VideoCard.tsx |
| 3 | Add useWorkoutSession hook, rewire dashboard + ExerciseTabs, delete useExerciseStream | 27c4b1b | useWorkoutSession.ts, useExerciseStream.ts (deleted), dashboard.tsx, ExerciseTabs.tsx, ExerciseTabs.test.tsx |

## Key Decisions

### Single WS Owner (Locked — No Change Permitted)
VideoCard.tsx is the SINGLE `new WebSocket(` constructor call site in `frontend/src/`. Verified by grep: exactly 1 match. `useWorkoutSession.ts` has zero `new WebSocket(` calls — it only accepts metrics via the `ingestMetrics()` function that dashboard.tsx wires to VideoCard's `onMetrics` callback.

### Cumulative Rep Delta Math (D-06)
The server resets its rep counter to 0 on each new WS connection. The client accumulates the running total using a delta approach:
- `cumulativeRepsRef` — client-owned running total (never resets while active)
- `prevConnectionRepsRef` — server reps seen at last update for current connection
- On each `ingestMetrics` call with `connected=true`: `delta = max(0, reps - prevReps)`, then `cumulativeReps += delta`, `prevReps = reps`
- On reconnect boundary (`wasConnected: false→true`): `prevReps = 0` (server has reset)
- Result: `cumulativeReps` is non-decreasing across reconnects

### VideoCard 6-State Machine
`idle → requesting → streaming → reconnecting → streaming` (success) or `error` (exhausted). Camera denied: `requesting → camera-denied → requesting` (Retry). Backoff: `[500, 1000, 2000, 4000, 8000]ms`, 5 attempts.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] ExerciseTabs.test.tsx tested old /api/send_string behavior**
- **Found during:** Task 3
- **Issue:** The existing ExerciseTabs.test.tsx asserted that `fetch('/api/send_string', ...)` was called on tab selection. Since ExerciseTabs.tsx was updated (D-02) to remove that POST, 3 tests failed.
- **Fix:** Rewrote ExerciseTabs.test.tsx to assert D-02 compliance — that `/api/send_string` is NOT called, and that `onExerciseSelect` is called immediately (no POST delay).
- **Files modified:** `frontend/src/components/dashboard/ExerciseTabs.test.tsx`
- **Commit:** 27c4b1b

## Verification Results

### Automated (all passing)

```
cd frontend && npx vitest run
Test Files  11 passed (11)
      Tests  42 passed (42)
```

### Grep checks (all PASS)

- VideoCard imports no `sonner`/`toast` and contains no `/api/video_feed`: PASS
- VideoCard calls `getUserMedia` with `{ video: { width: { ideal: 384 } } }`: PASS
- VideoCard opens `new WebSocket(... /api/pose)` with `binaryType = 'arraybuffer'`: PASS
- Frame send uses `setBigUint64(0, ..., true)` (LE frame-id, D-09): PASS
- `drawSkeleton` applies `padX`/`padY` correction (D-11): PASS
- JPEG quality 0.6 (D-10): PASS
- Exactly 1 `new WebSocket(` in src/ — in VideoCard.tsx: PASS
- No `new WebSocket(` in useWorkoutSession.ts: PASS
- No `useExerciseStream` in src/: PASS
- No functional `fetch('/api/send_string')` calls: PASS

## Known Stubs

None. All data flows from VideoCard's `onMetrics` → `useWorkoutSession.ingestMetrics` → dashboard state. The RepCounter is wired to `session.cumulativeReps`, GradeBadge to `session.grade`. No placeholder/hardcoded empty values that flow to UI rendering.

## Threat Flags

No new threat surface introduced beyond what the plan's threat model registers.

| Flag | File | Description |
|------|------|-------------|
| T-05-07 mitigated | VideoCard.tsx | MAX_IN_FLIGHT=2 backpressure prevents WS buffer flooding |
| T-05-08 mitigated | VideoCard.tsx | WS URL derived from `location.protocol`/`location.host` — same-origin |
| T-05-06 mitigated | VideoCard.tsx | No WS error codes/close codes surfaced in UI; only generic copy; console.error allowed |

## Self-Check: PASSED

- `frontend/src/components/dashboard/VideoCard.tsx` — EXISTS
- `frontend/src/hooks/useWorkoutSession.ts` — EXISTS
- `frontend/src/hooks/useWorkoutSession.test.ts` — EXISTS
- `frontend/src/hooks/useExerciseStream.ts` — DELETED (confirmed absent)
- Commits fe7b2a0, 1abc31d, 27c4b1b — all present in git log
- vitest: 42/42 tests PASS
