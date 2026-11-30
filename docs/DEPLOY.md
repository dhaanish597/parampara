# DEPLOY.md: runbook for the human

Order matters. The issuer DID contains the web domain, so fix the Vercel domain first, then sign credentials. Never put real values in the repo.

## Production hosts

| Part | Host | How it deploys |
| --- | --- | --- |
| Web | Vercel project `parampara-skill`, https://parampara-skill.vercel.app | By CLI from the repository root: `npx vercel deploy --prod --yes`. The project is not git-linked, so a push does not deploy it |
| API and worker | Render, https://parampara-api-oi83.onrender.com | Auto-deploys from GitHub `main` (`render.yaml`, `autoDeploy: true`) |
| Database, Storage, Auth | Hosted Supabase | Migrations and seed applied by hand |

Placeholders: `<REF>` Supabase project ref, `<VERCEL_DOMAIN>` e.g. `parampara.vercel.app`, `<API_HOST>` e.g. `parampara-api.onrender.com`.

## 1. Supabase (hosted, ap-south-1)

1. Create a project in region **ap-south-1 (Mumbai)**. Save the database password.
2. Authentication, Providers: enable **Anonymous sign-ins** (judge login uses it).
3. Collect from Project Settings: Project URL, anon key, service role key, JWT secret, and the **pooled** connection string (Settings, Database, Connection pooling, transaction mode).
4. Apply migrations in order (needs `psql`):

```bash
export DATABASE_URL='<pooled or direct connection string>'
for f in db/migrations/0001_init.sql db/migrations/0002_rls.sql db/migrations/0003_views.sql; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"
done
```

Do not run `make db-reset` against the hosted project: it drops the `public` schema.

5. Storage: create four **private** buckets named `clips`, `frames`, `audio`, `datasets` (Storage, New bucket, leave "Public" off). The API also creates a missing bucket on first use.
6. Take a manual `pg_dump` once seeded (see section 7).

## 2. Render (API and worker in one container)

1. Push the repo to GitHub.
2. Render, New, **Blueprint**, pick the repo. It reads `render.yaml` (Docker, region singapore, free plan, health check `/v1/health`).
3. Fill the `sync: false` variables when asked:

| Variable | Value |
| --- | --- |
| `PUBLIC_WEB_ORIGIN` | `https://<VERCEL_DOMAIN>` (set after step 3, or guess it now and fix later) |
| `ISSUER_DID` | `did:web:<VERCEL_DOMAIN>` |
| `ISSUER_ED25519_SEED_B64` | `uv run --project services/api python scripts/gen_issuer_seed.py` prints one. Keep it; changing it invalidates earlier credentials |
| `DATABASE_URL` | Supabase pooled connection string |
| `SUPABASE_URL` | `https://<REF>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | service role key |
| `SUPABASE_JWT_ISSUER` | `https://<REF>.supabase.co/auth/v1` |
| `SUPABASE_JWT_SECRET` | JWT secret (only needed if your project signs HS256) |
| `GEMINI_API_KEY` | Google AI Studio key |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` | optional |

4. Deploy. Check `curl https://<API_HOST>/v1/health`. The free plan sleeps after 15 idle minutes: curl health before every demo, and set an uptime ping every 5 minutes.
5. Local image check: `make deploy-api` builds the same image. Optionally set `RENDER_DEPLOY_HOOK_URL` to trigger a deploy from the Makefile.

## 3. Vercel (web)

Production is deployed by CLI from the repository root (`npx vercel deploy --prod --yes`) and is not git-linked. Project settings:

| Setting | Value |
| --- | --- |
| Framework preset | Next.js |
| Root Directory | `apps/web` (tick "Include source files outside of the Root Directory", needed for the pnpm workspace and `packages/contracts`) |
| Install Command | `cd ../.. && pnpm install --frozen-lockfile` |
| Build Command | `next build` (default) |
| Node.js version | 22.x |

Environment variables (Production and Preview):

```text
NEXT_PUBLIC_API_BASE=https://<API_HOST>
NEXT_PUBLIC_SUPABASE_URL=https://<REF>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
NEXT_PUBLIC_WEB_ORIGIN=https://<VERCEL_DOMAIN>
NEXT_PUBLIC_MODEL_LIVE=gemini-3.8-live
```

No `vercel.json` is needed. Keep the production domain fixed: issued credentials embed it.

## 4. Wire the domain through

1. Render env: `PUBLIC_WEB_ORIGIN=https://<VERCEL_DOMAIN>` (this also drives CORS), `ISSUER_DID=did:web:<VERCEL_DOMAIN>`. Redeploy.
2. Vercel env: `NEXT_PUBLIC_API_BASE=https://<API_HOST>`. Redeploy.
3. **Re-run the seed** so the sample credential is signed with the production DID and key:

```bash
export DATABASE_URL='<connection string>'
export APP_ENV=production
export PUBLIC_WEB_ORIGIN='https://<VERCEL_DOMAIN>'
export ISSUER_DID='did:web:<VERCEL_DOMAIN>'
export ISSUER_ED25519_SEED_B64='<same value as on Render>'
export SUPABASE_URL='https://<REF>.supabase.co'
export SUPABASE_SERVICE_ROLE_KEY='<service role key>'
uv run --project services/api python db/seed/seed.py
```

The seed is idempotent. Run it from a shell with no `services/api/.env` that points elsewhere.

## 5. Verify

```bash
curl -s https://<API_HOST>/v1/health
curl -s https://<VERCEL_DOMAIN>/.well-known/did.json     # id must be did:web:<VERCEL_DOMAIN>
```

Then open `https://<VERCEL_DOMAIN>/verify/70000000-0000-4000-8000-000000000001`. It must show **Verified**, and the tamper test must turn red.

## 6. Phone smoke test (BUILD_PLAN 34.2)

Use a phone on mobile data.

1. Open the production URL, tap **Try as judge**. The role switcher appears.
2. As master, record a 20-second clip; check in Storage that the upload arrived (the page does not report a failed upload); the trace drawer shows `finalize_clip`.
3. Open the seeded skill; start coaching as trainee; calibrate three zones and three parts.
4. The coach greets in Hindi (needs Gemini Live quota; otherwise it shows the scripted voice badge).
5. Do step 2 correctly; both evidence chips go green; the coach moves to step 3.
6. Move the phase wire toward N; "Ruko" plays within half a second; the coach explains.
7. Finish all steps; the summary shows a clean run or the right errors.
8. As supervisor, co-sign; the credential appears with a QR code.
9. Scan the QR with a second phone; "Verified" shows. Tap the tamper test; it turns red.
10. Open the wallet; the "Ledger verified" badge shows. Granting a scope needs the ID of a clip the signed-in user owns.
11. In the data room, open the seeded dataset; the viewer shows the labelled demo skeleton. (A new build is API-only: `POST /v1/datasets`.)
12. License the dataset; a watermark banner appears.
13. Royalties go to the seeded workers, so the judge account's earnings tab stays empty; check `royalty_events` in the database.
14. The dashboard shows updated licence totals, and any new session and credential.
15. The trace drawer showed agent activity on steps 2, 4 to 9 and 11.

## 7. Before submission

- `make check` and `make test-e2e` green on the tagged commit; `git tag v1.0-submission`.
- `pg_dump "$DATABASE_URL" > backup-$(date +%F).sql` and keep it out of the repo.
- Refresh `evals/EVAL_REPORT.md` (`make eval`) and `docs/USAGE.md` (`make usage`) against the production database.
- Add the demo video link in `README.md`.

## 8. Local demo for the video

```bash
make setup
cp services/api/.env.example services/api/.env         # fill GEMINI_API_KEY, DATABASE_URL etc.
cp apps/web/.env.example apps/web/.env.local
make db-reset        # local Postgres or `supabase start`, applies migrations 0001-0003, seeds
make dev             # web :3000, API :8000, worker
```

Phone cameras need HTTPS. Either run the web app on a local certificate:

```bash
pnpm --filter @parampara/web dev:https      # then open https://<your-LAN-IP>:3000 on the phone
```

The phone also needs an HTTPS API address (`NEXT_PUBLIC_API_BASE`), and the API's `PUBLIC_WEB_ORIGIN` must equal the web address.

or tunnel it (for example a Cloudflare tunnel to port 3000) and set `NEXT_PUBLIC_WEB_ORIGIN` to the tunnel URL. For the "Ruko" shot, record the phone screen and the bench together in the first 45 seconds.

## Rollback

Render: redeploy the previous deploy from the dashboard. Vercel: promote the previous deployment. Database: restore from the Supabase daily backup or the `pg_dump` above.
