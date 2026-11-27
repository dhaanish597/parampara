READY FOR CLAUDE REVIEW: group E

# Gemini Full-App Progress (D-013)

## NEEDS FROM HUMAN

| Item | Why needed | Exact command / action |
| --- | --- | --- |
| Playwright 390x844 visual screenshots & `next build` | macOS sandbox blocks Chromium Mach port bootstrap (`org.chromium.Chromium.MachPortRendezvousServer: Permission denied (1100)`), Next.js Turbopack FSEvents, and `fonts.googleapis.com` TLS inside tool shell | Run outside sandbox: `make dev` in terminal 1, then `pnpm --filter @parampara/web exec playwright test` and `pnpm --filter @parampara/web build` in terminal 2 |
| Real master & eval clips (T-004, T-046) | Physical bench recordings needed for real prompt tuning & evals | Record per BUILD_PLAN 5 & 29.1; until then generated test media is used and labelled clearly |
| Physical phone checks (Android Chrome & iPhone Safari) | Camera, MediaPipe fps, 6-min Live session, QR scan on a second phone, 10 blurred recordings | Run BUILD_PLAN 34.2 smoke test on physical phones over HTTPS |

## Completed Groups & Branches (stacked on `origin/main` `28ac0ce`)

- **Group A** (13/13 branches verified): Section 2 quality gate & real DB fixes.
- **Group B** (`T-014` `469f3ad`, `T-015` `2ba35a5`): Coach talks (M1) + `make dev`.
- **Group C** (`T-033` `a18a245`, `T-037` `9cdf376`): Trust (credentials issuance, browser Ed25519 verify + tamper test, QR card, session summary & replay).
- **Group D** (`T-027` `d983bff`, `T-021` `bbe8553`, `T-025` `a8c36c0`, `T-024` `291c7d4`, `T-028` `1e95437`): Master teaches (M2: TTS + `tts_hazards`, Skill Compiler graph & routes, face blur & canvas recorder, `/capture` & `/skills/[id]/review`, tacit interviewer).
- **Group E** (`T-036` `e882cac`, `T-035`): Consent (`docs/legal/consent-notice-v1.md` in plain Hindi & English, consent notice audio helper closing T-027 AC2, `/wallet` consent wallet + earnings tab with comprehension gate, chain verification badge, and revoke).

---
Proceeding immediately into **Group F (Data & money: T-040 Refinery deterministic pipeline, T-041 Refinery agent + dataset endpoints + `/datasets/[id]`, T-042 consent re-check at licence purchase, T-043 `/lab` data room)**.
