READY FOR CLAUDE REVIEW: groups A-I (ALL COMPLETE)

# Gemini Full-App Progress (D-013)

## NEEDS FROM HUMAN

| Item | Why needed | Exact command / action |
| --- | --- | --- |
| Playwright 390x844 E2E & `next build` | macOS sandbox blocks Chromium Mach port bootstrap (`org.chromium.Chromium.MachPortRendezvousServer: Permission denied (1100)`), Next.js Turbopack FSEvents, and `fonts.googleapis.com` TLS inside tool shell | Run outside sandbox: `make dev` in terminal 1, then `make test-e2e` and `pnpm --filter @parampara/web build` in terminal 2 |
| Optional PyPI installs (`langgraph`, `lerobot`) | Sandbox TLS blocks PyPI downloads | Outside sandbox: `cd services/api && uv add langgraph langgraph-checkpoint-postgres lerobot` if integrator wants live wheel imports |
| Real master & eval clips (T-004, T-046) + live `make eval` / `make usage` | Physical bench recordings and outbound Gemini API access needed for real evals & non-zero `USAGE.md` | Record per BUILD_PLAN 5 & 29.1, run live sessions, then `make eval && make usage` |
| Physical phone checks (Android Chrome & iPhone Safari) | Camera, MediaPipe fps, 6-min Live session, QR scan on a second phone, 10 blurred recordings | Run BUILD_PLAN 34.2 smoke test on physical phones over HTTPS |

## Completed Groups & Branches (stacked on `origin/main` `28ac0ce`)

- **Group A** (13/13 branches verified): Section 2 quality gate & real DB fixes (`Settings.for_testing()`, `ensure_profile_exists` 403, demo profile display name).
- **Group B** (`T-014` `469f3ad`, `T-015` `2ba35a5`): Coach talks (M1) + `make dev`.
- **Group C** (`T-033` `a18a245`, `T-037` `9cdf376`): Trust (credentials issuance, browser Ed25519 verify + tamper test, QR card, session summary & replay).
- **Group D** (`T-027` `d983bff`, `T-021` `bbe8553`, `T-025` `a8c36c0`, `T-024` `291c7d4`, `T-028` `1e95437`): Master teaches (M2: TTS + `tts_hazards`, Skill Compiler graph & routes, face blur & canvas recorder, `/capture` & `/skills/[id]/review`, tacit interviewer).
- **Group E** (`T-036` `e882cac`, `T-035` `fa71d20`): Consent (`docs/legal/consent-notice-v1.md`, consent notice audio helper closing T-027 AC2, `/wallet` consent wallet + earnings tab).
- **Group F** (`T-040` `0ca8bbf`, `T-041` `c6160db`, `T-043` `b871f09`): Data & money (128-dim refinery + LeRobot v3.0 export, refinery agent + dataset endpoints + `/datasets/[id]` viewer, T-042 purchase-time consent re-check `409 consent_changed`, `/lab` data room + `/wallet` earnings alignment).
- **Group G & H** (`T-044` `e38efae`, `T-045` `3778e82`, `T-047` `140406c`, `T-048` `5624b3b`): Numbers & E2E (`/v1/orgs/{id}/dashboard`, `/dashboard` 6-panel UI, `make eval` + `make usage` + `make test-e2e`, full idempotent JCS-hashed BUILD_PLAN 11.5 seed verified via `make db-reset` + double seed).
- **Group I** (`agent/gemini/T-050-audit` HEAD): OpenAPI regenerated (39 paths), whole-repo audit (`docs/audits/2026-11-27-audit.md`), final `make check` PASS on real local Supabase (**93 pytest / 1 skipped `RUN_LIVE`**, **24 files / 59 vitest**, 0 ruff/mypy/eslint/tsc/size/banned/gitleaks).
