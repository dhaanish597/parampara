READY FOR CLAUDE REVIEW: group B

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
- `469f3ad` `agent/gemini/T-014-edge-browser`: `lib/edge/{camera,mediapipe,audio,engine}.ts`, `components/coach/{CalibrationFlow,RukoBanner,EdgeDebugOverlay}.tsx`, `Makefile` `make dev`, Hindi/English i18n, tests (`engine.test.ts`, `CalibrationFlow.test.tsx`). `make check` pass (79/1 pytest, 47 vitest).
- `agent/gemini/T-015-coach-live-ui` (HEAD): `lib/live/{config,tools,frames,speaker,client}.ts`, `lib/coach/{machine,useCoachSession}.ts`, `components/coach/{CoachWorkspace,EvidencePanel}.tsx`, `app/coach/[skillVersionId]/page.tsx`, `/skills` Start coaching link, graceful `live-unavailable` fallback in `agents/coach/token.py`, regenerated `packages/contracts/src/openapi/paths.d.ts` from live API, Playwright config + `tests/e2e/coach.spec.ts`.
  - **Checks**: `make check` pass (**79 passed, 1 skipped [RUN_LIVE]** pytest on real local Supabase; **18 files / 50 passed** vitest; ruff, mypy, eslint, tsc, size_check, banned_terms, gitleaks all green).
  - **Real API verification**: real anonymous Supabase ES256 signup -> `POST /v1/demo/join` -> `GET /v1/skill-versions` -> `POST /v1/sessions` -> `POST /v1/sessions/{id}/calibration` -> `POST /v1/sessions/{id}/complete` (`200 OK`, `coach="scripted"`, `edge_fps=14.5`).

---
Proceeding immediately into **Group C (Trust: T-033 Credential issuance API + `verify.ts` + `/verify/[id]` & `/credentials/[id]` + `/.well-known/did.json`, then T-037 Session summary & replay)**.
