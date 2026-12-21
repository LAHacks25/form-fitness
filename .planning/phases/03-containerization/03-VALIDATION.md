---
phase: 3
slug: containerization
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-20
---

# Phase 3 — Validation Strategy

> Per-phase validation contract. Docker work is verified primarily by file-content
> assertions + a manual `docker compose up` smoke checkpoint, since the orchestrator
> environment may not have a Docker daemon (and image builds are slow).

---

## Test Infrastructure

| Property | Value |
|---|---|
| **Framework** | Static file-content checks (grep), `docker compose config` validation, optional `hadolint`; manual `docker compose up` smoke |
| **Config file** | n/a — no new pytest/vitest infra; Docker artifacts are config files |
| **Quick run command** | grep-based acceptance checks per task (Dockerfile/compose/nginx assertions) |
| **Full suite command** | `docker compose config` (compose syntax) + `docker build` per image (manual, slow) |
| **Estimated runtime** | grep checks <1s; full `docker compose up` ~3-5 min first build |

---

## Sampling Rate

- **After every task commit:** Run the task's grep/file-existence assertions
- **After backend code change (conditional TLS):** Run `pytest tests/test_security_config.py tests/test_auth_schema.py -x -q` to confirm no regression
- **Before phase verification:** `docker compose config` must parse; manual `docker compose up` must reach healthy
- **Max feedback latency:** grep <1s; compose config <5s

---

## Per-Task Verification Map

Filled by the planner. Expected shapes:
- Dockerfile assertions: `grep "FROM python:3.10-slim-bookworm" backend/Dockerfile`, multi-stage `COPY --from=`, `TFHUB_CACHE_DIR`, gunicorn CMD
- gunicorn.conf.py: `grep "worker_class = \"gthread\""`, `workers = 1`, `threads = 4`, `timeout = 0`, `preload_app = True`
- requirements.txt: `grep "tensorflow==2.19.0"` (NOT tensorflow-cpu), `opencv-python-headless`, exact `==` pins
- conditional TLS: `grep "mongodb+srv" backend/app/__init__.py` + `pytest` regression
- nginx.conf: `grep "proxy_buffering off"`, `proxy_read_timeout 3600s`, `try_files`
- docker-compose.yml: `docker compose config` parses; `grep "mongo_data"` named volume; healthchecks present
- .env.example: required vars present
- README camera doc: `grep -i "macOS" README.md` (or DOCKER.md)

---

## Wave 0 Requirements

None — no new test framework. The conditional-TLS code change is covered by the existing Phase 1/2 backend test suite (regression check).

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|---|---|---|---|
| `docker compose up` reaches healthy for all 3 services <60s | DOCK-07 | Requires Docker daemon + ~3-5 min build | `cp .env.example .env` (fill SECRET_KEY), `docker compose up --build`, watch for all 3 healthy |
| No "Downloading"/"tfhub.dev" in backend startup logs | DOCK-02 | Requires running container | `docker compose logs backend | grep -i "download\|tfhub"` returns nothing |
| `docker images form-fitness-backend` < 1.5 GB | DOCK-07 | Requires built image | `docker images | grep form-fitness-backend` |
| `docker compose down && up` preserves workouts | DOCK-05 | Requires DB round-trip | Log a workout, down, up, confirm it persists |
| `curl localhost/api/ping` <1s while `/api/video_feed` open | DOCK-04 | Requires live stack + browser | gthread worker not blocked by the stream |

---

## Validation Sign-Off

- [ ] All tasks have file-content assertions or are in Manual-Only table (filled by planner)
- [ ] `docker compose config` parses
- [ ] Backend regression suite green after conditional-TLS change
- [ ] Manual `docker compose up` smoke documented in checkpoint
- [ ] `nyquist_compliant: true` set after planner fills the map

**Approval:** pending
