---
status: partial
phase: 05-browser-based-camera-capture-pivot-acquisition-from-server-s
source: [05-VERIFICATION.md]
started: 2026-05-27T13:20:00Z
updated: 2026-05-27T13:20:00Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. Full-stack e2e in Docker (SC-3 + SC-4 runtime)
expected: `docker compose up --build` on macOS brings up mongo + backend + frontend healthy (backend logs show NO "Downloading"/tfhub.dev, NO "Illegal instruction"/"Bus error"). Open http://localhost, log in, pick an exercise, click Start Camera → browser native camera-permission prompt appears; live video renders; green skeleton overlay tracks the body with no drift; rep counter increments; form grade badge updates. DevTools → Network shows `/api/pose` with status **101** (WS upgrade through nginx).
result: [pending]

### 2. Permission-denied inline state (D-07)
expected: In a fresh tab, block camera permission, then click Start Camera. VideoCard shows the inline "Camera access needed" state with a working Retry button — NOT a toast, NOT a blank/dead screen.
result: [pending]

### 3. Reconnect rep-total preservation (D-06)
expected: During an active workout with reps accumulated, run `docker compose stop backend` then `docker compose start backend`. VideoCard shows a "Connection lost / reconnecting" state; the rep counter does NOT reset to 0; streaming resumes after reconnect with the cumulative rep total preserved.
result: [pending]

### 4. Perceived latency (SC-5)
expected: Live feed feels responsive — skeleton overlay updates in real time at a usable frame rate, comparable to the prior MJPEG baseline.
result: [pending]

## Summary

total: 4
passed: 0
issues: 0
pending: 4
skipped: 0
blocked: 0

## Gaps
