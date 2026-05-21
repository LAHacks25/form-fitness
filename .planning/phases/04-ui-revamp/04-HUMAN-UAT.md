---
status: partial
phase: 04-ui-revamp
source: [04-VERIFICATION.md]
started: 2026-05-20
updated: 2026-05-20
---

## Current Test

[awaiting human testing]

## Tests

### 1. No-FOUC dark render (UI-03, Success Criterion 1)
expected: `cd frontend && npm run dev`, open the app, hard-refresh any page — UI renders dark immediately with NO white flash; `<html>` has the `dark` class.
result: [pending]

### 2. localStorage clear still renders dark (UI-03, Success Criterion 1)
expected: In DevTools console run `localStorage.removeItem('vite-ui-theme')` then hard-refresh — still renders dark.
result: [pending]

### 3. Rep counter spring pulse (UI-07)
expected: With backend running on host (`cd backend && python run.py`) + webcam, log in → /dashboard → Start Camera → do reps — the `text-7xl` counter spring-pulses (~150ms) on each new rep.
result: [pending]

### 4. Live MJPEG video + error/retry (UI-06, D-11/D-12)
expected: With backend up, live video renders in the rounded card with a glassmorphic overlay grade badge. Stop the backend, click Retry — inline error card + Retry button + Sonner toast appear.
result: [pending]

### 5. Page transitions (UI-15)
expected: Navigate between authenticated routes (Dashboard / Workout Logger / Profile) — 250ms ease-out fade/slide transition plays.
result: [pending]

### 6. Chrome accessibility contrast audit (UI-16, Success Criterion 5)
expected: Run Chrome/Lighthouse accessibility audit on /dashboard — zero contrast errors; confirm glassmorphism appears ONLY on the video overlay badge, not on content cards (which are solid bg-zinc-800).
result: [pending]

## Summary

total: 6
passed: 0
issues: 0
pending: 6
skipped: 0
blocked: 0

## Gaps
