READY FOR CLAUDE REVIEW: group D

# Gemini Full-App Progress (D-013)

## NEEDS FROM HUMAN

| Item | Why needed | Exact command / action |
| --- | --- | --- |
| Playwright 390x844 visual screenshots & `next build` | macOS sandbox blocks Chromium Mach port bootstrap (`org.chromium.Chromium.MachPortRendezvousServer: Permission denied (1100)`), Next.js Turbopack FSEvents, and `fonts.googleapis.com` TLS inside tool shell | Run outside sandbox: `make dev` in terminal 1, then `pnpm --filter @parampara/web exec playwright test` and `pnpm --filter @parampara/web build` in terminal 2 |
| Real master & eval clips (T-004, T-046) | Physical bench recordings needed for real prompt tuning & evals | Record per BUILD_PLAN 5 & 29.1; until then generated test media is used and labelled clearly |
| Physical phone checks (Android Chrome & iPhone Safari) | Camera, MediaPipe fps, 6-min Live session, QR scan on a second phone, 10 blurred recordings | Run BUILD_PLAN 34.2 smoke test on physical phones over HTTPS |

## Completed Groups & Branches (stacked on `origin/main` `28ac0ce`)

### Group A — Section 2 Quality Gate & Real DB Fixes (13/13 branches verified)
- Fixed all 4 failures on real local Supabase with filled `.env` (`Settings.for_testing()`, `ensure_profile_exists` 403, demo profile display name). Verified `make check` on all 13 branches.

### Group B — Coach Talks (M1: T-014, T-015, T-020 Evidence UI, `make dev`)
- `469f3ad` `agent/gemini/T-014-edge-browser`
- `2ba35a5` `agent/gemini/T-015-coach-live-ui`

### Group C — Trust (T-033 Credentials & Verify, T-037 Session Summary & Replay)
- `a18a245` `agent/gemini/T-033-credentials-verify`
- `9cdf376` `agent/gemini/T-037-session-summary`

### Group D — Master Teaches (M2: T-027, T-021, T-025, T-024, T-028)
- `d983bff` `agent/gemini/T-027-tts-hazards`: `tools/tts.py`, `worker_jobs/tts_hazards.py`, real DB tests (`test_tts_hazards.py`).
- `bbe8553` `agent/gemini/T-021-skill-compiler`: verbatim prompts (`segmenter.md`, `predicate_writer.md`, `critic.md`, `sop_writer.md`), Postgres-checkpointed Skill Compiler state graph (25-node cap, revision loop, CR-006 draft `skill_versions`), `worker_jobs/compile_skill.py`, `api/routes/compiler.py`, real DB tests (`test_compiler.py`).
- `a8c36c0` `agent/gemini/T-025-blur-recorder`: `lib/edge/blur.ts`, `lib/edge/recorder.ts`, `tests/edge/blur.test.ts`.
- `291c7d4` `agent/gemini/T-024-capture-review`: `/capture` recording page, `/skills/[id]/review` supervisor review page with pinned lint/critic issues and Approve gate, `tests/capture/ReviewPage.test.tsx`.
- `agent/gemini/T-028-interviewer`: verbatim `interviewer/system.md`, audio-only Live config builder, `POST /v1/skill-versions/{id}/interview` & `/tips`, `/skills/[id]/interview` page, real DB test (`test_interviewer.py`).

---
Proceeding immediately into **Group E (Consent: T-036 Hindi copy & consent notice + notice audio closing T-027 AC2, then T-035 `/wallet` consent wallet UI)**.
