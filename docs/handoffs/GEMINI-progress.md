READY FOR CLAUDE REVIEW: group C

# Gemini Full-App Progress (D-013)

## NEEDS FROM HUMAN

| Item | Why needed | Exact command / action |
| --- | --- | --- |
| Playwright 390x844 visual screenshots & `next build` | macOS sandbox blocks Chromium Mach port bootstrap (`org.chromium.Chromium.MachPortRendezvousServer: Permission denied (1100)`), Next.js Turbopack FSEvents, and `fonts.googleapis.com` TLS inside tool shell | Run outside sandbox: `make dev` in terminal 1, then `pnpm --filter @parampara/web exec playwright test` and `pnpm --filter @parampara/web build` in terminal 2 |
| Real master & eval clips (T-004, T-046) | Physical bench recordings needed for real prompt tuning & evals | Record per BUILD_PLAN 5 & 29.1; until then generated test media is used and labelled clearly |
| Physical phone checks (Android Chrome & iPhone Safari) | Camera, MediaPipe fps, 6-min Live session, QR scan on a second phone | Run BUILD_PLAN 34.2 smoke test on physical phones over HTTPS |

## Completed Groups & Branches (stacked on `origin/main` `28ac0ce`)

### Group A — Section 2 Quality Gate & Real DB Fixes (13/13 branches verified)
- Fixed all 4 failures on real local Supabase with filled `.env`:
  - Added `Settings.for_testing()` isolated from `.env`/shell env.
  - Added `CurrentUser.has_profile` + `ensure_profile_exists(user)` returning `403 ApiError(code="profile_required")` on write routes (`consents`, `sessions`, `clips`, `licences`) instead of 500 `ForeignKeyViolation`.
  - Anonymous demo profiles now default to `"Judge (demo)"`.
- Verified `make check` PASS on all 13 branches (`58f856b`..`51b7d23`); tip `agent/gemini/T-023-clip-worker` passed **79 pytest / 1 skipped (`RUN_LIVE`)** on real local Supabase + **45 vitest**.

### Group B — Coach Talks (M1: T-014, T-015, T-020 Evidence UI, `make dev`)
- `469f3ad` `agent/gemini/T-014-edge-browser`: `lib/edge/{camera,mediapipe,audio,engine}.ts`, `components/coach/{CalibrationFlow,RukoBanner,EdgeDebugOverlay}.tsx`, `Makefile` `make dev`, Hindi/English i18n, tests (`engine.test.ts`, `CalibrationFlow.test.tsx`).
- `2ba35a5` `agent/gemini/T-015-coach-live-ui`: `lib/live/{config,tools,frames,speaker,client}.ts`, `lib/coach/{machine,useCoachSession}.ts`, `components/coach/{CoachWorkspace,EvidencePanel}.tsx`, `app/coach/[skillVersionId]/page.tsx`, `/skills` Start coaching link, graceful `live-unavailable` fallback in `agents/coach/token.py`, regenerated `paths.d.ts`, Playwright config + `tests/e2e/coach.spec.ts`.

### Group C — Trust (T-033 Credentials & Verify, T-037 Session Summary & Replay)
- `a18a245` `agent/gemini/T-033-credentials-verify`: `POST /v1/credentials`, public `GET /v1/credentials/{id}`, `POST /v1/credentials/{id}/revoke`, pure TS `lib/vc/verify.ts` passing all 3 shared vectors in `contracts/fixtures/vectors/vc-vectors.json`, `/.well-known/did.json` route, `/verify/[id]` with browser Ed25519 verification + one-tap tamper test button, `/credentials/[id]` with QR code & supervisor revoke, regenerated `paths.d.ts`, live `/.well-known/did.json` verified.
- `agent/gemini/T-037-session-summary`: added `trainee_user_id` to `GET /v1/sessions/{id}`, built `/sessions/[id]` summary & replay page (clean-run badge, step assurance badges, errors with timestamps, mastery bars, event markers, supervisor "Ready to certify (co-sign)" button calling `POST /v1/credentials`), unit test `SessionSummaryPage.test.tsx`.
  - **Checks**: `make check` PASS on real local Supabase (**80 passed, 1 skipped [RUN_LIVE]** pytest; **20 files / 53 passed** vitest; ruff, mypy, eslint, tsc, size_check, banned_terms, gitleaks all green).

---
Proceeding immediately into **Group D (Master teaches: T-027 TTS + `tts_hazards`, T-021 Skill Compiler LangGraph, T-025 face blur & canvas recorder, T-024 `/capture` & `/skills/[id]/review`, T-028 tacit interviewer)**.
