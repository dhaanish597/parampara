# Parampara — Final Submission Readiness & Remaining Work Report

**Date:** 2026-11-30 IST (Final Submission Day)  
**Codebases Audited:**
- Main worktree: `/Users/dhaanish/Documents/parampara` (`main` at `28ac0ce`, 26 Nov)
- Active build worktree: `/Users/dhaanish/Documents/pp-gemini` (`agent/gemini/T-050-audit` at `c5552dd`, 32 stacked branches ahead of `main`)

---

## 1. Executive Summary

- **Application Code Built (`pp-gemini`):** All 39 REST API endpoints, all 13 Next.js routes + `/.well-known/did.json`, all 186 Hindi/English i18n keys, pure edge vision modules, Ed25519 VC signing & browser verification, hash-chained consent ledger, royalty math, refinery pipeline, and dashboard views are implemented and pass `make check` on real local Supabase (**93 passed / 1 `RUN_LIVE` skipped** pytest; **24 files / 59 passed** vitest; 0 ruff/mypy/eslint/tsc/size/banned/gitleaks issues).
- **Critical Reality Check:**
  1. **`main` has not merged any of the 32 Gemini branches yet** (`main` still only has `T-001`, `T-002`, `T-012`).
  2. **8 concrete app wiring gaps** exist inside `pp-gemini` that will break or visibly stub a live judge walkthrough if not fixed before deploy.
  3. **Zero production infrastructure is deployed yet** (`services/api/Dockerfile` is missing; no hosted Supabase, Render API, or Vercel production URL).
  4. **Submission documentation (`README.md`, `ARCHITECTURE.md`, `IMPACT.md`, `PRIVACY.md`) and real media/evals (`T-004`, `T-046`, real `EVAL_REPORT.md`, non-zero `USAGE.md`, demo video)** are still missing.

---

## 2. Detailed Breakdown of Everything Remaining

### A. Must-Fix Application & Wiring Gaps in `pp-gemini` (P0 — Fix Before Deploy)

| # | Area | File(s) | Exact Gap Found in Codebase | Required Fix |
| --- | --- | --- | --- | --- |
| 1 | **Judge navigation & Sample Verify link** | `apps/web/app/page.tsx`, `apps/web/app/layout.tsx` | Landing page still renders `Verify a sample credential · Coming soon` instead of linking to `/verify/70000000-0000-4000-8000-000000000001`. After login, only `/skills` is linked — no nav links to `/capture`, `/wallet`, `/lab`, or `/dashboard`. | Replace "Coming soon" with a live `<Link href="/verify/70000000-0000-4000-8000-000000000001">` and add a compact role-aware nav bar (`Skills`, `Capture`, `Wallet`, `Lab`, `Dashboard`). |
| 2 | **Seeded credential signature mismatch** | `db/seed/seed.py` | Inserts static `contracts/fixtures/credential.json` signed with the fixture test key rather than `ISSUER_ED25519_SEED_B64` from `.env`, so `/verify/70000000-0000-4000-8000-000000000001` will fail browser Ed25519 verification against `/.well-known/did.json`. | Sign the seeded Pooja credential inside `seed.py` using `ISSUER_ED25519_SEED_B64` and `ISSUER_DID` from `Settings()`. |
| 3 | **Live Coach mic audio capture** | `apps/web/lib/live/mic.ts` (missing), `apps/web/lib/coach/useCoachSession.ts` | `client.ts`, `frames.ts`, `speaker.ts`, and `tools.ts` exist, but `mic.ts` (16 kHz mono PCM16 AudioWorklet capture sending `audio/pcm;rate=16000` to Gemini Live per BUILD_PLAN 16.6) is missing. | Add `apps/web/lib/live/mic.ts` and connect it to `LiveClient` in `useCoachSession.ts` so trainees can talk to Ustaad live. |
| 4 | **Capture page live face blur** | `apps/web/app/capture/page.tsx` | Calls `drawBlurredFrame(ctx, video, [], ...)` with an empty `faces = []` array instead of passing detected face boxes from `FaceDetector`. | Wire `FaceDetector` from `apps/web/lib/edge/mediapipe.ts` into the `/capture` preview loop so faces are actually blurred on-device before recording. |
| 5 | **W3C VC JSON-LD context file** | `apps/web/public/contexts/skill/v1.jsonld` (missing) | Referenced in every issued `ProofOfSkillCredential["@context"]` (`https://<domain>/contexts/skill/v1.jsonld`), but the static file does not exist yet. | Create `apps/web/public/contexts/skill/v1.jsonld`. |
| 6 | **Session clip upload URL** | `services/api/src/parampara/api/routes/sessions.py` | `POST /v1/sessions` returns `signed_url = "{public_web_origin}/api/local-upload/{clip_id}"`, which is not a real route (whereas `POST /v1/clips` uses real Supabase Storage signed URLs). | Mint a real Supabase Storage signed upload URL via `tools/storage.py` (same as `routes/clips.py`) so session recordings actually upload. |
| 7 | **Dataset episode viewer canvas** | `apps/web/app/datasets/[id]/page.tsx`, `services/api/src/parampara/api/routes/datasets.py` | Displays a text placeholder (`Blurred ego video + 128-dim hand keypoints`) and returns unimplemented `/api/datasets/...` URLs. | Return signed Storage URLs (or demo sample clip + keypoint JSON) and draw an interactive `<canvas>` hand-skeleton overlay synced to playback / scrubber. |
| 8 | **Outside-sandbox build & E2E verification** | `apps/web/tests/e2e/coach.spec.ts` | `next build` and `make test-e2e` could not run inside the macOS agent sandbox. Current E2E spec only covers judge login → `/skills` → `/coach` calibration. | Run `pnpm --filter @parampara/web build` and `make test-e2e` on host terminal; expand E2E to cover `/verify` tamper test, `/wallet` consent, `/lab` licence, and `/dashboard`. |

### B. Deployment, Merge & CI (Claude Code Lane: `T-017`, `T-049`, `T-053`)

| Task | Status | What Needs to Be Done |
| --- | --- | --- |
| **Merge 32 stacked branches** | Not started | Push `pp-gemini` branches, review/squash-merge into `main`, update `docs/TASKS.md`. |
| **`T-017` Dockerfile & CI** | Missing `Dockerfile`; 20-line stub `ci.yml` | Create `services/api/Dockerfile` (Python 3.12 slim + `ffmpeg` + `uv` running Uvicorn + background worker together per BUILD_PLAN 30.2); expand `.github/workflows/ci.yml` with E2E smoke. |
| **`T-049` Production Deploy** | Not deployed | 1) Create hosted Supabase project (`ap-south-1`), enable Anonymous Sign-In, apply migrations `0001`–`0003` + `seed.py`, create private buckets (`clips`, `frames`, `audio`, `datasets`). 2) Deploy API+worker container to Render with production env vars. 3) Deploy `apps/web` to Vercel on fixed production domain (lock `ISSUER_DID=did:web:<domain>` before issuing real credentials). 4) Verify `https://<domain>/.well-known/did.json` and `GET /v1/health`. |
| **`T-053` Tag & Freeze** | Not started | Tag `v1.0-submission` on the live production commit and protect `main`. |

### C. Submission Documentation (`T-051`)

| File | Current State | Required for Submission (BUILD_PLAN 34.1 & 34.3) |
| --- | --- | --- |
| `README.md` | 15-line placeholder | Full submission README: one-liner, live URL + 60-second judge how-to-test, Frontier 04 framing, architecture overview, real eval/usage numbers, prior-work note. |
| `docs/ARCHITECTURE.md` | Missing | System architecture with Mermaid diagrams from BUILD_PLAN Section 6 + exported architecture PNG for the submission form. |
| `docs/IMPACT.md` + Impact PDF | Missing | Impact case (workers, factories, robotics data royalties) + exported PDF for the form. |
| `docs/PRIVACY.md` | Missing | DPDP alignment, face-blur pipeline, consent ledger, no-surveillance guarantees, breach runbook. |
| `docs/USAGE.md` | 0 calls (post-reset) | Run real live Gemini sessions (Coach, Verifier, Compiler, TTS), then run `make usage` to populate real non-zero token/latency/cost numbers. |
| `evals/EVAL_REPORT.md` | 2-run synthetic smoke | Run `make eval` on recorded bench clips (or explicitly scope the recorded run count) so real verifier & edge metrics appear. |

### D. Physical Bench Recordings, Phone Test & Submission (`T-000`, `T-004`, `T-026`, `T-046`, `T-052`)

| Task | Current State | What Needs to Be Done |
| --- | --- | --- |
| **`T-000` Accounts & Registration** | `todo` on board | Confirm Hack2skill registration, Render, Vercel, hosted Supabase, Langfuse, and Gemini free-tier key are all active. |
| **`T-004` & `T-046` Real Bench Clips** | `evals/runs/` & `evals/labels/` empty | Record 1 master demo clip (60–180 s, Hindi narration) + practice/eval runs covering clean runs and mistakes M1–M5 on the unpowered terminal-wiring bench. |
| **`T-026` Prompt Tuning** | Not run | Compile the real master clip through `/capture` → Skill Compiler, verify steps/hazards/lint, log in `docs/research/compiler-tuning.md` (cuttable per BUILD_PLAN 33.3 if time is tight). |
| **34.2 Phone Smoke Test** | Not run | Run the 15-step smoke test over HTTPS on Android Chrome + iPhone Safari (judge login, coach Hindi greeting, two-key pass, "Ruko" interrupt, QR scan on second phone + tamper red, consent grant + chain verified, lab licence + earnings, dashboard). |
| **`T-052` Demo Video & Form** | Not started | Record 2–3 minute demo video showing the **"Ruko" moment in the first 45 seconds**, fill Hack2skill form with matching one-liner/Frontier 04/numbers, save confirmation screenshot. |

---

## 3. Recommended Execution Timeline (Strict Order)

1. **Phase 1 — Fix the 6 P0 App Wiring Gaps in `pp-gemini` (~60–90 min):**
   - Fix `page.tsx` (live sample `/verify` link + top nav bar to all 6 journeys), `seed.py` (sign seeded VC with `ISSUER_ED25519_SEED_B64`), `public/contexts/skill/v1.jsonld`, `lib/live/mic.ts` (16 kHz PCM mic), `capture/page.tsx` (`FaceDetector` boxes into `drawBlurredFrame`), and `routes/sessions.py` (real Supabase Storage signed upload URL).
   - Run `make check`, `pnpm --filter @parampara/web build`, and `make test-e2e` outside the sandbox.
2. **Phase 2 — Merge to `main` & Build Deploy Infra (~45 min):**
   - Push `pp-gemini` branches, merge into `main`, add `services/api/Dockerfile` (`T-017`), and update `.github/workflows/ci.yml`.
3. **Phase 3 — Production Deploy (`T-049`, ~45–60 min):**
   - Provision hosted Supabase (`ap-south-1`, anonymous sign-in ON, storage buckets, migrations + full seed).
   - Deploy API + worker to Render; deploy web to Vercel on the fixed production domain.
   - Verify `GET /v1/health` and `GET https://<domain>/.well-known/did.json`.
4. **Phase 4 — Live Bench Runs, Real Telemetry & Phone Smoke (`T-004`, `T-046`, 34.2, ~60–90 min):**
   - Run real live sessions on Android Chrome & iPhone Safari over HTTPS against the production URL (warming Render first).
   - Record real bench clips & run `make eval && make usage` against the production/local DB so `EVAL_REPORT.md` and `docs/USAGE.md` contain real non-zero numbers.
   - Complete the 15-step 34.2 smoke test (including QR scan on a second phone + tamper test).
5. **Phase 5 — Submission Docs, Video & Freeze (`T-051`, `T-052`, `T-053`, ~60–90 min):**
   - Write final `README.md`, `docs/ARCHITECTURE.md` (+ PNG), `docs/IMPACT.md` (+ PDF), and `docs/PRIVACY.md`.
   - Record the 2–3 minute demo video ("Ruko" in first 45 s).
   - Commit final docs, verify `make check` green, tag `v1.0-submission`, submit the Hack2skill form, and save the confirmation screenshot.
