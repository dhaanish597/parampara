# apps/web

The Parampara PWA: Next.js (App Router), React, TypeScript strict, Tailwind. Setup and product overview are in the [root README](../../README.md).

## Layout

| Path | Contents |
| --- | --- |
| `app/` | Routes: `/`, `/skills`, `/coach/[skillVersionId]`, `/capture`, `/sessions/[id]`, `/credentials/[id]`, `/verify/[id]`, `/wallet`, `/lab`, `/datasets/[id]`, `/dashboard`, `/.well-known/did.json` |
| `lib/edge` | On-device vision: features, hazard rules, face blur, recorder, hazard audio |
| `lib/live` | Gemini Live client, microphone, speaker, tool calls. `config.ts` holds the Live model id |
| `lib/coach` | State machine and two-key logic |
| `lib/vc` | Browser credential verification |
| `lib/i18n` | `hi.json` and `en.json`; English is the default, Hindi is one tap away |

## Commands

Run from the repository root.

```bash
cp apps/web/.env.example apps/web/.env.local
pnpm --filter @parampara/web dev          # http://localhost:3000
pnpm --filter @parampara/web dev:https    # self-signed HTTPS for camera access
pnpm --filter @parampara/web test         # vitest
pnpm --filter @parampara/web typecheck
pnpm --filter @parampara/web build
make test-e2e                             # Playwright, needs the app and API running
```

Only `NEXT_PUBLIC_*` values reach the browser. The Gemini API key never does.
