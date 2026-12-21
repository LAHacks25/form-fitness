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

> One row per plan task. Automated commands mirror each task's `<verify><automated>`. Anchored to the 5 ROADMAP success criteria.

| Task ID | Plan | Wave | Requirement | SC | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|----|-----------:|-----------------|-----------|-------------------|-------------|--------|
| P01-T1 | 05-01 | 1 | P5-WS-01 | SC-2 | T-05-SC | flask-sock pinned & importable (pre-audited [OK] package) | unit | `conda run -n lahax python -c "import flask_sock; from app.extensions import sock; print(type(sock).__name__)" 2>&1 \| grep -q "Sock"` | ❌ W0 | ⬜ pending |
| P01-T2 | 05-01 | 1 | P5-WS-01 | SC-2, SC-4 | T-05-01, T-05-02, T-05-04 | WS auth gate + per-conn Perceiver + frame-id echo + decode guard | unit | `grep -q "current_user.is_authenticated" backend/app/blueprints/pose_ws.py && grep -q "ws.close" … && grep -q "Perciever(current_app.movenet_module)" … && grep -q "int.from_bytes(msg[:8], 'little')" … && conda run -n lahax python -c "ast.parse(open('backend/app/blueprints/pose_ws.py').read())"` | ❌ W0 | ⬜ pending |
| P01-T3 | 05-01 | 1 | P5-WS-01 | SC-2 | T-05-03 | sock wired, /api/pose registered on sock, 8MB max_message_size, app boots | integration | `grep -q "app.movenet_module = movenet_module" … && grep -q "sock.init_app(app)" … && grep -q "SOCK_SERVER_OPTIONS" … && grep -Eq "@sock\.route\(\s*['\"]/api/pose['\"]" backend/app/blueprints/pose_ws.py && conda run -n lahax python -c "…assert hasattr(app,'movenet_module'); assert '/api/pose' in str(sock._handlers)…"` | ❌ W0 | ⬜ pending |
| P02-T1 | 05-02 | 1 | P5-CAM-01, P5-PERMISSION-01, P5-RECONNECT-01 | SC-1, SC-4 | — | WS+getUserMedia test mocks; cumulative-rep non-decrease test | unit (red guardrails) | `grep -q "MockWebSocket" frontend/src/test/setup.ts && grep -q "getUserMedia" …/VideoCard.test.tsx && grep -q "NotAllowedError" …/VideoCard.test.tsx && test -f …/useWorkoutSession.test.ts && grep -q "cumulativeReps" …/useWorkoutSession.test.ts` | ❌ W0 | ⬜ pending |
| P02-T2 | 05-02 | 1 | P5-CAM-01, P5-CLIENT-01, P5-PERMISSION-01 | SC-1 | T-05-06, T-05-07, T-05-08 | getUserMedia + WS + padding-aware drawSkeleton (padX/padY); no sonner/video_feed | unit | `grep -q "getUserMedia" …/VideoCard.tsx && grep -q "/api/pose" … && grep -q "drawSkeleton" … && grep -q "setBigUint64" … && grep -q "0.6" … && grep -q "padX" … && grep -q "padY" … && ! grep -q 'from "sonner"' … && ! grep -q "/api/video_feed" …` | ❌ W0 | ⬜ pending |
| P02-T3 | 05-02 | 1 | P5-CLIENT-01, P5-RECONNECT-01 | SC-4 | T-05-09 | single WS owner (VideoCard); send_string/useExerciseStream removed; vitest green | integration | `test -f …/useWorkoutSession.ts && ! test -f …/useExerciseStream.ts && ! grep -rq "/api/send_string" src/ && ! grep -rq "useExerciseStream" src/ && [ "$(grep -rE 'new[[:space:]]+WebSocket[[:space:]]*\(' src/ \| wc -l)" -eq 1 ] && grep -qE 'new WebSocket' …/VideoCard.tsx && ! grep -qE 'new WebSocket' …/useWorkoutSession.ts && npx vitest run` | ❌ W0 | ⬜ pending |
| P03-T1 | 05-03 | 2 | P5-CAM-01, DOCK-01 | SC-1, SC-2 | — | No CAMERA_INDEX/camera_bp/camera_service; WS wiring retained | unit | `! grep -q "CAMERA_INDEX" backend/config.py && ! grep -q "CAMERA_INDEX" backend/app/__init__.py && ! grep -q "camera_bp" backend/app/__init__.py && ! grep -q "app.camera_service" backend/app/__init__.py && grep -q "from .blueprints import pose_ws" … && grep -q "app.movenet_module" …` | ✅ | ⬜ pending |
| P03-T2 | 05-03 | 2 | P5-CAM-01, DOCK-01 | SC-2 | — | camera.py deleted; no VideoCapture/CameraWorker/old endpoints; WS-only app boots | integration | `! test -f backend/app/blueprints/camera.py && ! grep -rq "cv2.VideoCapture" backend/app/ && ! grep -rq "CameraWorker" backend/app/ && ! grep -rq "/api/video_feed\|/api/exercise_data_stream\|/api/send_string\|/api/stop_camera" backend/app/ && grep -q "class CameraService" …/camera_service.py && conda run -n lahax python -c "…create_app()…"` | ✅ | ⬜ pending |
| P03-T3 | 05-03 | 2 | DOCK-01 | SC-5 | T-05-01 | gthread/threads=8/max_requests=0; no VideoCapture; valid syntax | unit | `grep -q 'worker_class = "gthread"' backend/gunicorn.conf.py && grep -q "threads = 8" … && grep -q "max_requests = 0" … && ! grep -q "VideoCapture" … && conda run -n lahax python -c "ast.parse(open('backend/gunicorn.conf.py').read())"` | ✅ | ⬜ pending |
| P04-T1 | 05-04 | 3 | DOCK-01 | SC-3 | — | nginx WS upgrade headers present on /api/ block | unit | `grep -q 'proxy_set_header Upgrade $http_upgrade;' frontend/nginx/nginx.conf && grep -q 'proxy_set_header Connection "upgrade";' … && ! grep -q 'proxy_set_header Connection "";' …` | ✅ | ⬜ pending |
| P04-T2 | 05-04 | 3 | DOCK-01 | SC-3 | — | compose pins linux/arm64; `docker compose config` valid | integration | `grep -q "platform: linux/arm64" docker-compose.yml && ! grep -q "platform: linux/amd64" … && docker compose config >/dev/null 2>&1 && docker compose config 2>/dev/null \| grep -q "linux/arm64"` | ✅ | ⬜ pending |
| P04-T3 | 05-04 | 3 | DOCK-01 | SC-3, SC-5 | — | End-to-end browser→WS→pose smoke in Docker on macOS | manual (checkpoint) | manual e2e — see Manual-Only Verifications | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky · File Exists ❌ W0 = test file created in Wave 0*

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
