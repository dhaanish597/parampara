# Parampara

**One master worker's demonstration becomes a live Hindi AI coach, a verifiable Proof-of-Skill credential, and robot-training data the workers own and earn royalties on.**

That is the product goal. [Status and known limitations](#status-and-known-limitations) says exactly how far this build gets.

BUILD 2036, TiE Global Summit 2026. **Frontier 04.**

| Live | Link |
| --- | --- |
| Demo video | https://youtu.be/667Ej9W9pG8 |
| Web app | https://parampara-skill.vercel.app |
| API health | https://parampara-api-oi83.onrender.com/v1/health |
| API docs (OpenAPI) | https://parampara-api-oi83.onrender.com/docs |
| Sample credential | https://parampara-skill.vercel.app/verify/70000000-0000-4000-8000-000000000001 |

[![Watch the demo video](https://img.youtube.com/vi/667Ej9W9pG8/hqdefault.jpg)](https://youtu.be/667Ej9W9pG8)

## The problem

- India's skilled trades (electricians, fitters, technicians) pass on craft by watching a master. When the master retires or leaves, the knowledge goes with them.
- Much of this workforce is informal. Skills are real but hard to prove to a new employer.
- Robotics labs need egocentric manipulation data of skilled hands, and the people whose hands produce it are rarely asked, informed or paid.

## What Parampara does

The loop is Capture, Coach, Certify, Consent, Compensate.

1. **Capture.** A master records a demonstration, face-blurred on the device before upload. A compiler graph drafts a skill graph for supervisor review (see the limitations: it does not read the footage yet).
2. **Coach ("Ustaad").** A trainee points a phone at an unpowered bench. Gemini Live coaches in Hindi. An on-device rule calls "Ruko!" when a held part stays near the wrong terminal. A step is verified under the **two-key rule**: the on-device check and a vision verdict must agree within 5 seconds. If the verifier is unavailable twice, a manual confirm moves on and is labelled as manual.
3. **Certify.** After the required clean runs and a supervisor co-sign, a W3C Verifiable Credential is issued, signed with Ed25519 (`eddsa-jcs-2022`) under a `did:web` issuer. The verify page checks the signature in the browser and has a tamper test.
4. **Consent and compensate.** Grants and revocations go into a hash-chained consent ledger, scoped by purpose. Datasets are filtered by effective consent, consent is checked again at licence time, and each licence records a royalty split with test-mode payouts.

The design rule: agents perceive, reason and talk; deterministic tools measure, sign and enforce. No model output alone completes a step, issues a credential, writes consent or moves money.

## Try it (judges)

Open https://parampara-skill.vercel.app. The free API host sleeps when idle, so the first request can take about 30 to 60 seconds. The UI opens in English; the **हिंदी** button in the header switches to Hindi. The coach speaks Hindi.

1. Before signing in, tap **Verify a sample credential**. It shows **Verified**. Tap **Run tamper test**; it turns red. (This is demo seed data: placeholder names such as "Trainee" and "Master" and a placeholder evidence root, signed with the live issuer key.)
2. Go back and tap **Try as judge**. Anonymous sign-in joins the demo training centre with every role.
3. **Skills**: open the seeded 3-way terminal block wiring skill and tap **Start coaching**. Allow camera and microphone and calibrate three zones and three wire colours. With a bench or coloured stand-ins, hold the phase wire near N to trigger "Ruko!". The seeded hazard has no audio clip, so this relies on the browser having a Hindi (`hi-IN`) speech voice. If Gemini Live is unavailable, the coach shows **Scripted voice**.
4. **Wallet**: see the four consent scopes and the **Ledger verified** badge, which checks the whole hash chain. A new judge account's own ledger is empty (seeded records belong to a seeded worker), and granting consent needs the ID of a clip you own.
5. **Data room**: open the seeded demo dataset, then tap **License this dataset**. A watermark confirms the licence. The royalty events are recorded for the seeded workers and organisations, so they do not appear in your own Wallet.
6. **Dashboard**: the Factory Command Centre shows learning status, step hotspots, credentials and data earnings, with no worker ranking.

**Agent activity** in the header shows what the agents did.

## Status and known limitations

This is a hackathon build. What is incomplete:

- **The Skill Compiler does not watch the video yet.** Its ingest step sends the model only the clip ID, not the footage, so compiled graphs are not grounded in the recording. The demo uses the seeded skill graph from `contracts/fixtures`.
- **Tacit interview** tips are typed and saved on the web page; the live voice conversation is not wired in the UI.
- **Datasets** built by the worker are consent-filtered database records with a data card, and their episode statistics are placeholders. The LeRobot v3.0 writer in `agents/refinery` is unit-tested but not called by the build job, so no dataset files or hand keypoints are exported. The viewer draws a labelled demo skeleton for seeded data. There is no server-side second blur pass.
- **Pre-generated hazard audio** is not played yet: the session returns a storage path rather than a playable URL, so "Ruko!" falls back to the browser's speech synthesis.
- **Payouts** are test mode only. Both providers only record a reference; no payment gateway is called.
- **Evaluation** is a synthetic smoke fixture. The repo holds no physical bench recordings, so there are no field accuracy numbers.
- **Free tiers:** Gemini quota can limit live model calls (the coach has a scripted fallback), and the API cold-starts in about 30 to 60 seconds.

## Architecture

```mermaid
flowchart TB
  subgraph Phone["Browser: Next.js PWA"]
    EDGE[Edge engine: MediaPipe, zones, hazard rules] --> FSM[Coach state machine, two-key logic]
    BLUR[Face blur and recorder]
  end
  FSM <-->|single-use token| LIVE[Gemini Live]
  FSM -->|HTTPS| API[FastAPI /v1 on Render]
  BLUR -->|signed upload| STORE[(Supabase Storage)]
  API --> VERIFY[Verifier agent]
  API --> TRUST[Trust tools: VC, Merkle, consent ledger, royalties]
  API --> DB[(Supabase Postgres)]
  DB --> WORKER[Job worker: compiler, TTS, datasets]
  VERIFY --> GEMINI[Gemini API]
  WORKER --> GEMINI
```

The API and worker run in one Docker container. More diagrams: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

| Layer | Choice |
| --- | --- |
| Web | Next.js PWA, TypeScript strict, Vercel |
| On-device | MediaPipe (hands, faces), canvas face blur, rule engine |
| API and worker | FastAPI, Python 3.12, uv, Pydantic v2, plain SQL, Render (Docker) |
| Data | Supabase Postgres (RLS), Storage, anonymous Auth |
| AI | `gemini-3.8-live` (coach), `gemini-3.5-flash` (compiler, verifier), `gemini-3.5-flash-lite` (text, verifier fallback), `gemini-3.8-flash-lite-tts` (Hindi audio); optional Langfuse |
| Trust | Ed25519, JCS (RFC 8785), `did:web`, hash-chained ledger |
| Contracts | JSON Schema generating TypeScript and Pydantic types |

## Safety and privacy

- No face recognition, no biometric identification, and no per-worker speed, idle-time or ranking features. `scripts/banned_terms.py` checks code, SQL and contracts.
- Demonstration recordings and coaching still frames are face-blurred on the device before they leave it; if the face detector is unavailable, frames are held back. Coaching sessions are not recorded as video.
- Dataset builds and licences require an effective consent scope, checked at both points.
- The browser never receives the Gemini API key; it gets single-use ephemeral tokens.
- Training benches are never powered, and the coach prompt forbids live electrical advice.

Details: [docs/PRIVACY.md](docs/PRIVACY.md). Impact case: [docs/IMPACT.md](docs/IMPACT.md).

## Quality gate and tests

`make check` runs ruff, mypy, pytest, eslint, tsc, vitest, the contract drift check, the size check, the banned-terms check and gitleaks. GitHub Actions runs on every push: the API lint, types and tests against a Postgres service, the web lint, types and tests, the API Docker build and a gitleaks scan.

[`evals/EVAL_REPORT.md`](evals/EVAL_REPORT.md) is generated from a **synthetic smoke fixture** and only exercises the harness. [`docs/USAGE.md`](docs/USAGE.md) is generated by `make usage` from the `model_calls` table; the committed copy records no calls.

## Repository map

| Path | Contents |
| --- | --- |
| [`apps/web`](apps/web/README.md) | Next.js PWA |
| [`services/api`](services/api/README.md) | FastAPI API, agents, deterministic tools, worker |
| `contracts/`, `packages/contracts` | JSON schemas, fixtures, generated types |
| [`db`](db/README.md) | Migrations and idempotent seed |
| [`evals`](evals/README.md) | Eval and usage harness |
| `docs/` | Architecture, impact, privacy, deploy runbook, consent notice |
| `render.yaml`, `services/api/Dockerfile` | API deployment |

## Local setup

Requires Node 22+, pnpm, uv (Python 3.12), `psql`, and a Supabase project or the Supabase CLI (sign-in uses Supabase Auth). `ffmpeg` is needed to process clips and `gitleaks` for `make check`.

```bash
make setup
cp services/api/.env.example services/api/.env   # fill in values; never commit them
cp apps/web/.env.example apps/web/.env.local
supabase start                                   # or point DATABASE_URL at your own database
make db-reset                                    # DROPS the public schema, then migrates and seeds
make dev                                         # web :3000, API :8000, worker
make check
```

`make db-reset` reads `DATABASE_URL` from the shell, not from `.env`; without it, it uses local Supabase (port 54322), then local Postgres (port 5432). Never run it against a hosted database.

Phone cameras need HTTPS. `pnpm --filter @parampara/web dev:https` serves the web app over HTTPS, but a phone also needs an HTTPS API whose `PUBLIC_WEB_ORIGIN` allows that address, so the deployed site is the simplest phone test. Deployment: [docs/DEPLOY.md](docs/DEPLOY.md).
