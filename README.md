# Parampara

**One master worker's demonstration becomes a live Hindi AI coach, a verifiable Proof-of-Skill credential, and robot-training data the workers own and earn royalties on.**

BUILD 2036, TiE Global Summit 2026. **Frontier 04.**

Live app: https://parampara-skill.vercel.app <!-- demo video link goes here -->

## The problem

- India's skilled trades (electricians, fitters, technicians) pass on craft by watching a master. When the master retires or leaves, the knowledge goes with them.
- Most of this workforce is informal. Skills are real but unprovable: no certificate a new employer can check, and classroom certification is out of reach for many.
- Robotics labs need egocentric manipulation data of skilled hands, and the people whose hands produce it are rarely asked, informed or paid.

## What Parampara does

The loop is Capture, Coach, Certify, Consent, Compensate.

1. **Ustaad, the live Hindi coach.** A trainee points a phone at the bench. A coach speaks Hindi through Gemini Live and stops a mistake before it happens: a pre-error rule on the device fires the local "Ruko!" clip within a fraction of a second. A step counts as done only under the **two-key rule**: the on-device check and a vision verdict must both pass within 5 seconds.
2. **Proof-of-Skill.** After clean runs and a supervisor co-sign, a W3C Verifiable Credential is issued, signed with Ed25519 (eddsa-jcs-2022), the issuer published as `did:web`. Anyone scans the QR and the browser verifies the signature itself, including a tamper test.
3. **Robot-training data the workers own.** Each worker grants revocable, purpose-bound consent, recorded in a hash-chained consent ledger. Consented sessions become LeRobot-style datasets; a licence to a lab triggers a royalty split to the master and trainees (test-mode payouts).

The design rule: agents perceive, reason and talk; deterministic tools measure, sign and enforce. No model output alone completes a step, issues a credential, writes consent or moves money.

## Try it in 60 seconds (judges)

Open `https://parampara-skill.vercel.app` on a phone (the free API tier may need about 30 seconds to wake the first time).

1. Tap **Try as judge**. No sign-up.
2. **Skills**: open the seeded skill, 3-way terminal block wiring.
3. **Coach**: start as trainee, calibrate, and follow Ustaad. Move the phase wire toward N and hear "Ruko!".
4. **Verify**: open the sample credential from the landing page; it shows Verified. Tap the tamper test; it turns red.
5. **Wallet**: view consent scopes and the ledger ("Chain verified").
6. **Lab**: as the lab buyer, license the dataset and watch royalty events appear.
7. **Dashboard**: the Factory Command Centre shows skill matrix, time to competency and mistake hotspots, with no per-worker ranking.

The agent trace drawer shows what each agent did and why.

## Architecture in brief

A Next.js PWA runs the edge engine (MediaPipe hands and faces, zone geometry, pre-error rules, face blur) and the coach state machine in the browser. It talks to Gemini Live over a short-lived token. A FastAPI service on Render, with a background worker in the same container, handles the REST API, the Skill Compiler, the verifier, trust services (VC signing, Merkle, consent ledger, royalties) and an LLM gateway that records every model call. Supabase provides Postgres with RLS, Storage and anonymous auth. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for diagrams and [docs/DECISIONS.md](docs/DECISIONS.md) for why.

## Tech stack

| Layer | Choice |
| --- | --- |
| Web | Next.js PWA, TypeScript strict, Vercel |
| On-device | MediaPipe (hands, faces), canvas face blur, rule engine |
| API and worker | FastAPI, Python 3.12, uv, Pydantic v2, plain SQL, Render (Docker) |
| Data | Supabase Postgres (RLS, pgvector), Storage, Auth |
| AI | Gemini Live (coach), Gemini Flash and Flash-Lite (compiler, verifier), Gemini TTS (Hindi hazard clips), Langfuse |
| Trust | Ed25519, JCS (RFC 8785), did:web, hash-chained ledger |
| Contracts | JSON Schema generating TypeScript and Pydantic types |

## Safety and privacy guarantees

- No face recognition, no biometric identification, and no per-worker productivity, speed, idle-time or ranking features. `scripts/banned_terms.py` enforces this in CI.
- Faces are blurred on the device before any recording leaves the phone.
- No model output alone completes a step, issues a credential, writes consent or moves money.
- Every use of a clip beyond the worker's own coaching needs an effective consent scope, checked at export and again at licence time.
- Payouts run in test mode only, and the UI says so.
- The browser never sees the Gemini API key; it gets single-use ephemeral tokens.
- Training benches are never powered, and the coach refuses live electrical advice.

Details: [docs/PRIVACY.md](docs/PRIVACY.md). Impact case: [docs/IMPACT.md](docs/IMPACT.md).

## Evaluation and usage

Reported exactly as the repo currently holds them:

- [`evals/EVAL_REPORT.md`](evals/EVAL_REPORT.md) currently reflects a **synthetic smoke fixture**, not physical bench recordings. The numbers there verify the harness and are not a claim about field accuracy. The 30 physical bench runs (T-046) are being populated and the report will be regenerated with `make eval`.
- [`docs/USAGE.md`](docs/USAGE.md) is generated by `make usage` from the `model_calls` table. It shows no calls until the production database has served real traffic, and is being populated.

## Repository map

| Path | Contents |
| --- | --- |
| `apps/web` | Next.js PWA: `lib/edge`, `lib/live`, `lib/coach`, `lib/vc`, `lib/i18n` |
| `services/api/src/parampara` | FastAPI `api/`, LLM `agents/`, deterministic `tools/`, `db/`, `telemetry/`, `worker.py` |
| `contracts/` | JSON schemas and fixtures (source of truth for data shapes) |
| `db/` | Migrations and idempotent seed |
| `evals/` | Eval harness and labels |
| `docs/` | Build plan, decisions, architecture, impact, privacy, deploy runbook, handoffs |
| `render.yaml`, `services/api/Dockerfile` | API deployment |

## Local setup

Requires Node 22+, pnpm, uv, Docker (optional), Postgres or the Supabase CLI.

```bash
make setup
cp services/api/.env.example services/api/.env      # fill in values; never commit them
cp apps/web/.env.example apps/web/.env.local
make db-reset      # migrations and seed
make dev           # web :3000, API :8000, worker
make check         # the quality gate
```

Phone camera access needs HTTPS: `pnpm --filter @parampara/web dev:https`. Deployment: [docs/DEPLOY.md](docs/DEPLOY.md).

## Team and prior work

Built by Dhaanish with three coding agents working as one engineer with three pairs of hands: Claude Code (lead and integrator), Codex (module builder and reviewer) and Gemini (researcher and auditor), under one rulebook, [AGENTS.md](AGENTS.md). This is a fresh repository; patterns are reused from the builder's earlier projects.
