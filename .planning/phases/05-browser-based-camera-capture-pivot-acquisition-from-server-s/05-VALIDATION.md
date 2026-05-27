---
phase: 05
slug: browser-based-camera-capture-pivot-acquisition-from-server-s
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-27
---

# Phase 05 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | pytest (backend) / vitest (frontend) — confirm during Wave 0 |
| **Config file** | backend/pytest.ini or pyproject.toml; frontend/vitest config — confirm during planning |
| **Quick run command** | `cd backend && pytest -q` |
| **Full suite command** | `cd backend && pytest && cd ../frontend && npm test` |
| **Estimated runtime** | ~30 seconds |

---

## Sampling Rate

- **After every task commit:** Run quick command for the touched side (backend pytest or frontend vitest)
- **After every plan wave:** Run full suite command
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

> Populated by the planner per task. Anchored to the 5 ROADMAP success criteria.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| TBD | — | — | SC-1..SC-5 | T-05-* | WS rejects unauthenticated upgrade | unit/integration | TBD by planner | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Validation Architecture (per success criterion)

| SC | What must be TRUE | Validation approach |
|----|-------------------|---------------------|
| SC-1 | Browser native camera prompt; no server device index | Manual (browser permission UX) + source assertion: no `CAMERA_INDEX` in backend/config.py |
| SC-2 | No `cv2.VideoCapture` in live path; WS returns keypoints+metrics | Source assertion: `grep -L cv2.VideoCapture` over live path; integration test posting a frame over WS → keypoints reply |
| SC-3 | Full stack via `docker compose up` on macOS; pose works e2e | Manual e2e through browser + `docker compose config` validity check |
| SC-4 | Frame ordering preserved; rep/grading correct | Automated: frame-id monotonicity test on server WS handler; rep-count regression test |
| SC-5 | Responsive feed at usable fps | Manual perceived-latency check (spike 001 validated baseline) |

---

## Wave 0 Requirements

- [ ] Confirm/establish pytest harness for the WS handler (frame-id ordering, auth rejection) — backend
- [ ] Confirm/establish vitest harness for the WS client hook + VideoCard states — frontend
- [ ] Shared fixtures: a synthetic JPEG frame + a fake authenticated session for WS tests

*Planner finalizes Wave 0 stubs against the per-task map.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Native camera-permission prompt + device pick | SC-1 | Browser-mediated UX, not scriptable in CI | Start a workout, observe prompt, switch camera |
| Permission-denied inline state + Retry | D-07 | Requires denying OS/browser permission | Block camera, confirm inline "camera access needed" + working Retry |
| Full-stack pose e2e in Docker on macOS | SC-3 | Requires live webcam + container runtime | `docker compose up`, run a workout, confirm skeleton overlay + reps |
| Perceived latency comparable to MJPEG | SC-5 | Subjective responsiveness | Compare feel vs prior MJPEG baseline |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
