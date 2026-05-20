---
phase: 4
slug: ui-revamp
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-20
---

# Phase 4 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest 2.1.9 + @testing-library/react + jsdom (already installed) |
| **Config file** | `frontend/vitest.config.ts` (exists — jsdom + globals) + `frontend/src/test/setup.ts` (exists — imports jest-dom) |
| **Quick run command** | `cd frontend && npx vitest run --changed` |
| **Full suite command** | `cd frontend && npx vitest run` |
| **Estimated runtime** | ~30 seconds |

---

## Sampling Rate

- **After every task commit:** Run `cd frontend && npx vitest run --changed`
- **After every plan wave:** Run `cd frontend && npx vitest run`
- **Before `/gsd:verify-work`:** Full suite must be green + `npx tsc --noEmit` clean
- **Max feedback latency:** 30 seconds

---

## Per-Task Verification Map

> Filled by the planner per task. Each PLAN.md task maps a UI-XX requirement to an automated command (vitest / `tsc --noEmit` / `grep` assertion) or a manual visual check below.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| _planner fills_ | — | — | UI-XX | — | — | — | — | — | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] Add `EventSource` / `matchMedia` / `ResizeObserver` polyfills to existing `frontend/src/test/setup.ts` (needed for SSE rep-stream and shadcn component tests in jsdom)

*Test framework already installed AND configured (vitest 2.1.9 + `frontend/vitest.config.ts` + `src/test/setup.ts`) — no framework install or config block needed.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| No white flash on hard refresh; dark renders before React mounts | UI-03 | FOUC is a paint-timing artifact not observable in jsdom | Hard-refresh each page; run `localStorage.removeItem('vite-ui-theme')` then refresh — must still render dark |
| Dashboard Chrome accessibility audit reports zero contrast errors | UI-16 | Requires Chrome DevTools/Lighthouse, not unit-testable | Run Chrome accessibility audit on `/dashboard`; expect zero contrast errors; confirm glassmorphism only on video overlay badge |
| Rep counter spring-pulse on each new rep | UI-07 | Animation timing/feel is visual | Trigger reps; observe ~150ms spring pulse on the `text-7xl` counter |
| Live MJPEG video renders in rounded card; error/retry state on feed failure | UI-06, D-11/D-12 | Live stream + camera not available in jsdom | Load dashboard with backend up (video shows) and down (inline error card + Retry + Sonner toast) |
| Page transitions 250ms ease-out via AnimatePresence | UI-15 | Visual timing | Navigate between routes; observe fade/ease-out transition |

*Automated coverage targets: `grep` assertions for UI-01/UI-02 (deps installed, zero `frontend/src/pages/**.css`), component render tests for Tabs/Table/Dialog/Badge/Skeleton presence, and `tsc --noEmit` for strict-TS compliance.*

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
