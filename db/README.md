# db

PostgreSQL schema and demo data for Parampara.

| File | Contents |
| --- | --- |
| `migrations/0001_init.sql` | Tables and types |
| `migrations/0002_rls.sql` | Row-level security and the append-only guard on consent records |
| `migrations/0003_views.sql` | Dashboard views |
| `seed/seed.py` | Idempotent demo seed: organisations, demo users, skill, sessions, credential, consents, dataset, licence |
| `reset.sh` | Local reset: drops `public`, applies migrations, runs the seed |

## Local reset

```bash
make db-reset
```

`reset.sh` uses `DATABASE_URL` from the shell if set, otherwise local Supabase (port 54322), otherwise local Postgres (port 5432). **It drops the `public` schema. Never point it at a hosted database.** Without pgvector it substitutes a local shim type.

## Hosted database

Apply the three migrations in order with `psql`, then run the seed with the production issuer settings so the sample credential verifies. Steps: [docs/DEPLOY.md](../docs/DEPLOY.md).

All seeded names, sessions, licences and the sample credential contents are demo data.
