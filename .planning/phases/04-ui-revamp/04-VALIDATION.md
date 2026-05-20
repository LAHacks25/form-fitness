---
phase: 4
slug: ui-revamp
status: approved
nyquist_compliant: true
wave_0_complete: true
created: 2026-05-20
reconciled: 2026-05-20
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

> Reconciled against the 4 PLAN.md files (2026-05-20). Each implementation task maps a UI-XX requirement to its `<automated>` command; `checkpoint:human-verify` tasks map to the Manual-Only Verifications table below.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 04-01-01 | 01 | 1 | UI-01, UI-04 | T-04-SC | Slopcheck-clean pinned deps; no untrusted install | grep/CLI | `test -f src/lib/utils.ts && test -d src/components/ui && grep -q tailwindcss vite.config.ts && grep -q '"@/\*"' tsconfig.app.json && grep -q ResizeObserver src/test/setup.ts` | ✅ W0 (polyfills) | ⬜ pending |
| 04-01-02 | 01 | 1 | UI-02, UI-03, UI-04, UI-14 | T-04-FOUC | FOUC inline script has no untrusted/interpolated data | unit + grep | `vitest run src/components/theme-provider.test.tsx && [zero src/pages/*.css] && grep -q '@import "tailwindcss"' src/index.css` | ✅ | ⬜ pending |
| 04-01-03 | 01 | 1 | UI-03 | — | N/A | manual | checkpoint — see Manual-Only (no-FOUC dark render) | — | ⬜ pending |
| 04-02-01 | 02 | 2 | UI-05, UI-15 | T-04-AUTH | RequireAuth guard preserved on app-shell routes | tsc + grep | `tsc --noEmit && grep -q key={location.pathname} src/App.tsx && grep -q RequireAuth src/App.tsx && grep -q 'collapsible="icon"' AppSidebar.tsx && grep -q response.json LogoutButton.tsx` | ✅ | ⬜ pending |
| 04-02-02 | 02 | 2 | UI-05 (chatbot shell) | T-04-XSS | No `dangerouslySetInnerHTML` in chat render | tsc + grep | `tsc --noEmit && ! grep -rq dangerouslySetInnerHTML src/components/chat/ && grep -q VITE_GEMINI_API_URL ChatBot.tsx` | ✅ | ⬜ pending |
| 04-03-01 | 03 | 2 | UI-07, UI-08 | — | N/A | unit + grep | `vitest run RepCounter.test.tsx GradeBadge.test.tsx && tsc --noEmit && grep -q exercise_data_stream useExerciseStream.ts && grep -q tabular-nums RepCounter.tsx` | ✅ | ⬜ pending |
| 04-03-02 | 03 | 2 | UI-06, UI-09, UI-16, UI-14 | T-04-V7 | Stream error shows safe message, no internal leak | unit + grep | `vitest run ExerciseTabs.test.tsx VideoCard.test.tsx && tsc --noEmit && grep -q send_string ExerciseTabs.tsx && grep -q video_feed VideoCard.tsx && grep -q backdrop-blur VideoCard.tsx` | ✅ | ⬜ pending |
| 04-03-03 | 03 | 2 | UI-06, UI-07, UI-08, UI-16 | — | N/A | manual | checkpoint — see Manual-Only (hero stream/pulse/grade/glass) | — | ⬜ pending |
| 04-04-01 | 04 | 2 | UI-10, UI-14 | T-04-AUTH | `credentials: include` on workout CRUD | unit + grep | `vitest run workoutlogger.test.tsx && tsc --noEmit && grep -q filtered workoutlogger.tsx && ! grep -q workouts.map workoutlogger.tsx` | ✅ | ⬜ pending |
| 04-04-02 | 04 | 2 | UI-11, UI-12, UI-13, UI-14 | T-04-AUTH | Auth endpoints use session cookie; inline validation | unit + grep | `vitest run profile.test.tsx && tsc --noEmit && test ! -f AuthForm.tsx && test ! -f Carousel.tsx && grep -q auth/login login.tsx && grep -q auth/register signup.tsx` | ✅ | ⬜ pending |
| 04-04-03 | 04 | 2 | UI-10, UI-11, UI-12, UI-13 | — | N/A | manual | checkpoint — see Manual-Only (Logger/auth/Profile/Home) | — | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*
*Threat refs map to each plan's `<threat_model>` STRIDE register. Coverage continuity: no 3 consecutive implementation tasks lack an automated verify.*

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

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (EventSource/matchMedia/ResizeObserver polyfills land in 04-01-01)
- [x] No watch-mode flags
- [x] Feedback latency < 30s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-05-20
