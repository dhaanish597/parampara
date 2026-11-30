# ARCHITECTURE.md

Source of truth for behaviour is `docs/BUILD_PLAN.md`; this page is the picture. Reasons for each choice are in [DECISIONS.md](DECISIONS.md). Where the build stops short of the design, the page says so; the full list is in the [README](../README.md#status-and-known-limitations).

**The design rule.** Agents perceive, reason and talk. Deterministic tools measure, sign and enforce. A verifier signs off before anything counts. No LLM output is trusted alone for a step completion, a credential, a consent record or a payment.

## 1. Components

```mermaid
flowchart TB
  subgraph Phone["Phone or laptop browser (Next.js PWA)"]
    CAM[Camera and mic] --> EDGE[Edge engine: MediaPipe hands, faces, colour parts, rules]
    EDGE --> BLUR[Face blur and canvas recorder]
    EDGE --> FSM[Coach state machine]
    FSM <--> LIVECLIENT[Live client: audio, 1 fps frames, tool router]
  end
  LIVECLIENT <-->|WebSocket, short-lived token| LIVE[Gemini Live API]
  FSM -->|HTTPS JSON| API
  BLUR -->|signed upload| STORE[(Supabase Storage)]
  subgraph Backend["Backend (FastAPI on Render, one container with the worker)"]
    API[REST API /v1] -->|jobs table| ORCH[Job worker]
    ORCH --> COMPILER[Skill Compiler graph]
    ORCH --> REFINERY[Dataset build]
    API --> VERIFIER[Verifier agent]
    API --> TRUST[Trust services: VC, Merkle, consent ledger, scopes, royalties]
    COMPILER --> LLM[LLM gateway with routing and telemetry]
    VERIFIER --> LLM
  end
  LLM -->|HTTPS| GEMINI[Gemini API: Flash, Flash-Lite, TTS]
  API --> DB[(Supabase Postgres)]
  TRUST --> DB
  LLM --> LANGFUSE[Langfuse]
  LLM --> DB
```

| Component | Owns | Never does |
| --- | --- | --- |
| Edge engine (browser) | Hand and face detection, part colour, zone geometry, pre-error rules, edge keys, face blur, recording | Verify with Gemini directly; store data without consent |
| Live client (browser) | The real-time conversation, coach tool calls, audio playback | Decide step completion |
| Coach state machine (browser) | Current step, two-key combination, mode, event batching | Sign or store anything permanent |
| REST API | Auth, persistence, ephemeral token minting, verification calls, credentials, consent, licences | Long-running work inside a request |
| Job worker | Clip finalising, skill compilation, dataset builds, TTS generation | Anything user-facing and synchronous |
| LLM gateway | Routing, retries, timeouts, telemetry for every non-Live call | Business decisions |
| Trust services | Signing, hashing, chain, scope checks, royalty maths | Any LLM call |

## 2. Coach session: step completion (two-key rule)

```mermaid
sequenceDiagram
  participant T as Trainee
  participant E as Edge engine
  participant S as State machine
  participant L as Live coach
  participant A as API /verify
  participant V as Verifier (Flash)
  T->>E: places wire in terminal
  E->>S: edge_key(step, pass)
  S->>A: POST verify(step, frame, edge summary)
  L->>S: tool request_step_check(step)
  A->>V: frame + reference keyframe + predicates
  V-->>A: VerifierVerdict(pass, confidence)
  A-->>S: verdict
  S->>S: both keys pass within 5 s, step complete
  S->>L: [SYSTEM] step verified, next step
  L->>T: Hindi guidance for the next step
```

**Pre-error interrupt** runs fully on the device ([D-003](DECISIONS.md)):

```mermaid
sequenceDiagram
  participant E as Edge engine
  participant S as State machine
  participant P as Local audio
  participant L as Live coach
  E->>S: wrong_part_near_zone sustained 400 ms
  S->>P: speak the Hindi hazard warning ("Ruko!")
  S->>L: [EDGE] part moved toward the wrong zone, explain in one sentence
  S->>S: log step_event risk
```

Today the audio is the browser's `hi-IN` speech synthesis: the TTS job stores clips, but the session returns a storage path (empty for the seeded skill), not a playable URL.

## 3. Skill compile pipeline (Capture)

```mermaid
flowchart LR
  CLIP[Master clip, face-blurred] --> SEG[Segmenter]
  SEG --> PRED[Predicate writer]
  PRED --> CRIT[Critic]
  CRIT --> SOP[SOP writer and Hindi translation]
  SOP --> GRAPH[Skill Graph, versioned]
  INT[Tacit interviewer] --> GRAPH
  GRAPH --> HUMAN[Master reviews and publishes]
```

Worker jobs run these agents through the LLM gateway; every call writes a `model_calls` row and a one-line `trace_events` summary for the trace drawer.

Not yet built: the ingest node sends only the clip ID to the model, not the video, so drafts are not grounded in the footage. The interviewer has API routes, but the web page saves typed tips and opens no voice session.

## 4. Credential issue and verify

```mermaid
sequenceDiagram
  participant M as Mastery engine (BKT)
  participant Sup as Supervisor
  participant API as API
  participant TS as Trust services
  participant W as Web /verify
  M->>API: enough clean runs
  Sup->>API: co-sign
  API->>TS: build VC, canonicalise (JCS), sign Ed25519
  TS-->>API: ProofOfSkillCredential
  W->>W: fetch /.well-known/did.json (did:web)
  W->>W: recompute JCS hash, verify signature in the browser
  W-->>W: Verified, or red on any tamper
```

The issuer key is a server secret; the public key is published in the did:web document served by the web app (proxied from the API) ([D-007](DECISIONS.md)).

## 5. Consent, licence and royalty

```mermaid
flowchart LR
  WALLET[Worker grants or revokes scope] --> LEDGER[(Hash-chained consent ledger)]
  LEDGER --> EXPORT{Effective scope at export?}
  EXPORT -->|yes| REF[Dataset record and data card]
  EXPORT -->|no| DROP[Clip excluded]
  REF --> LIC{Effective scope at licence time?}
  LIC -->|yes| ROY[Royalty split: platform 25, factory 10, workers 65]
  ROY --> POOL[Worker pool: master 50, trainees 40, reviewer 10]
  POOL --> PAY[Payout, test mode]
  LIC -->|no| BLOCK[Licence refused]
```

The LeRobot v3.0 writer (`agents/refinery/pipeline.py`) is unit-tested but not called by the build job, so no dataset files are exported yet.

Scope is checked twice, at export and at licence time, so a revocation between the two takes effect. The ledger is a hash chain in Postgres, not a blockchain ([D-008](DECISIONS.md)); the split is in [D-009](DECISIONS.md); payouts are test mode with a simulated fallback ([D-010](DECISIONS.md)).

## 6. Key design decisions

| Decision | Link |
| --- | --- |
| Two-key rule for step completion | [D-002](DECISIONS.md) |
| Pre-error interrupts on the device | [D-003](DECISIONS.md) |
| Contract-first generated types | [D-004](DECISIONS.md) |
| Gemini Live with context compression and resumption | [D-005](DECISIONS.md) |
| Bayesian Knowledge Tracing with fixed parameters | [D-006](DECISIONS.md) |
| W3C VCs, eddsa-jcs-2022, did:web | [D-007](DECISIONS.md) |
| Hash-chained consent ledger | [D-008](DECISIONS.md) |
| Royalty split and payouts in test mode | [D-009](DECISIONS.md), [D-010](DECISIONS.md) |
| Gemini free tier only | [D-011](DECISIONS.md) |

## 7. Deployment

Web on Vercel (project `parampara-skill`, deployed by CLI); API and worker in one Docker container on Render (`render.yaml`, auto-deploy from `main`); Postgres, Storage and anonymous auth on Supabase. Runbook: [DEPLOY.md](DEPLOY.md).
