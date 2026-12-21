# FOOTLY Backend

Node.js + Express + TypeScript REST API for the FOOTLY project.

This backend is prepared for PostgreSQL connectivity (via `pg`).  
It includes a SQL schema for the current FOOTLY domain model, but **no automatic migration is run** and **no seed data is inserted** by default.

## Requirements

- Node.js 20+
- npm
- A PostgreSQL connection string (Supabase/Postgres/Render Postgres/local)

## Setup

1. Open a terminal in `backend/`:

```bash
cd backend
```

2. Install dependencies:

```bash
npm install
```

3. Create a local `.env` file from the example:

```bash
# Windows PowerShell
Copy-Item .env.example .env
```

4. Edit `.env` and set `DATABASE_URL` to your PostgreSQL connection string.

## Environment variables

See `.env.example`.

- `PORT` - Port for the API server (default: `4000`)
- `DATABASE_URL` - PostgreSQL connection string used by `pg`
- `CORS_ORIGIN` - Comma-separated exact frontend origin(s) for production/Vercel (default: `http://localhost:5173`; wildcards are rejected)
- `CORS_ORIGIN_PATTERNS` - Optional comma-separated HTTPS hostname patterns for preview deployments, e.g. `https://aaa-*-dy-8a45.vercel.app` (wildcards only inside hostname labels)
- `CORS_DEV_ORIGINS` - Optional comma-separated exact local-development origins for testing from another device, e.g. `http://192.168.0.103:5173` (HTTP only, port `5173`, no wildcards; update manually when the LAN IP changes)
- `DB_SSL` - `true`/`false` (defaults to `true` for non-local hosts, `false` for localhost)
- `FOOTBALL_API_KEY` - API-Football v3 key. Required only for the manual sync; never commit it.
- `FOOTBALL_API_BASE_URL` - Provider base URL (default: `https://v3.football.api-sports.io`)
- `FOOTBALL_API_TIMEOUT_MS` - Per-request timeout (default: `15000`)
- `FOOTBALL_API_MAX_RETRIES` - Retries for 429/5xx/timeouts (default: `3`)
- `FOOTBALL_API_MIN_INTERVAL_MS` - Minimum gap between requests (default: `500`)
- `FOOTBALL_API_DAILY_LIMIT` - Local safety budget (default: `100`)
- `FOOTBALL_API_SYNC_MAX_REQUESTS` - Default per-run request budget (default: `40`)

## Run locally

Development (watch mode):

```bash
npm run dev
```

Type check:

```bash
npm run typecheck
```

Build:

```bash
npm run build
```

Start production build:

```bash
npm run start
```

## Database schema / migration

The PostgreSQL schema is defined in `database/schema.sql` (tables for leagues, teams, players, player season stats, matches, match events, match stats, standings).

Migration script: `database/migrate.ts` (executes `schema.sql` using the existing `pg` pool and `DATABASE_URL`).

Run manually (only when you intend to change the database):

```bash
npm run db:migrate
```

Notes:
- The migration is **not** executed automatically.
- The schema preserves existing slug IDs (e.g. `arsenal`, `m-live-1`) to keep current frontend routes stable.
- The migration creates/ensures tables and indexes only; it does not seed demo data.

### API-Football schema migration (manual, required before sync)

`database/migrations/20261214_add_external_ids_and_nullable_api_fields.sql`
adds `provider`/`external_id`, unique indexes, and nullable real-world fields.
It is safe to re-run and keeps backups as `*_backup_20261214_api` tables.

Review first (no writes):

```bash
npm run db:apply -- database/migrations/20261214_add_external_ids_and_nullable_api_fields.sql
```

Apply only when you intend to change the target database:

```bash
npm run db:apply -- database/migrations/20261214_add_external_ids_and_nullable_api_fields.sql --yes
```

## API-Football sync (manual, opt-in)

The server **never** calls API-Football on startup and no HTTP route triggers a
sync. Use the CLI explicitly:

```bash
# fetch/validate only, no writes
npm run sync:api-football -- --dry-run --max-requests=10

# one league, current season, matches only
npm run sync:api-football -- --leagues=premier-league

# include statistics and events (one extra request per fixture)
npm run sync:api-football -- --leagues=premier-league --with-stats --with-events
```

The sync is idempotent and does not delete demo rows. Existing `logo_url`
values (including Supabase Storage URLs) are never overwritten by the team
sync; new teams receive the provider logo URL. `--max-requests` is a hard limit
covering every HTTP attempt, including retries, and `--max-fixtures` stops
paginating as soon as the limit is reached. The CLI prints a JSON report with
counts, skipped/ambiguous fixtures, warnings and exact request usage.

`--dry-run` performs read-only API requests and never issues INSERT/UPDATE/DELETE.
Local mock checks (no network, no real database):

```bash
npm run sync:api-football:verify
```

## Demo data seed (manual)

Seed script: `database/seed.ts`  
It reads the existing frontend demo data from `../src/data/*.ts` and UPSERTs it into PostgreSQL inside a single transaction.

Run manually (only when you intend to change the database):

```bash
npm run db:seed
```

Notes:
- The seed is **not** executed automatically.
- The script preserves original slug IDs and relations.
- Re-running is safe (UPSERT-based; no duplicate inserts for the same IDs).
- On any error, the transaction is rolled back.

## API

### `GET /api/health`

Checks backend process health and PostgreSQL availability (`SELECT 1`).

Example success response (`200`):

```json
{
  "status": "ok",
  "timestamp": "2026-12-08T12:00:00.000Z",
  "services": {
    "api": "up",
    "database": "up"
  }
}
```

If the database is unavailable, the endpoint returns `503` with `status: "degraded"` and an error message.

## User auth endpoints

`/api/me` routes require `Authorization: Bearer <Supabase access token>`. Tokens are
verified server-side:

- **Asymmetric (current Supabase signing key):** ES256 (ECC P-256) and RS256 tokens
  are verified using the project JWKS at
  `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`. The URL is derived from the
  server-side `SUPABASE_URL` env var. Keys are cached by `kid` for 10 minutes,
  refreshed lazily for unknown `kid`s (30s cooldown), fetched with a 5s timeout,
  and a previously cached key is kept as a grace fallback if JWKS is temporarily
  unavailable. If no key is available, the API responds `503`.
- **Legacy HS256:** verified only with `SUPABASE_JWT_SECRET` (Supabase "Previous
  signing key"), if configured. Without it, HS256 tokens are rejected.

The algorithm from the token header must be in the strict allowlist
`HS256/ES256/RS256`; `none` and other algorithms are rejected. `exp` and `nbf` are
validated, an explicit numeric `exp` is required, and the user id is taken only from
the verified `sub` claim (UUID). Never expose `SUPABASE_JWT_SECRET` or any
`service_role` key to the frontend.

Render environment variables:

- `SUPABASE_URL` — **required** for current ES256/RS256 tokens (project base URL,
  e.g. `https://PROJECT_REF.supabase.co`); JWKS is derived from it.
- `SUPABASE_JWT_SECRET` — **optional**, only for legacy HS256 tokens (Supabase
  "Previous signing key"). Can be left empty once all sessions use ES256.
- `DATABASE_URL`, `CORS_ORIGIN` — as before.

Tests: `npm test` / `npm run test:auth` (local keys and mocked JWKS; no network or
real Supabase project required). `npm run test:jwks:live` fetches the project's
public JWKS (`SUPABASE_JWKS_TEST_URL` override supported), validates the ES256
P-256 key and skips if the endpoint is unreachable; it uses no secrets and no
real user tokens.

## Username uniqueness (`profiles.username`)

Registration validates usernames on the frontend and via the public
`GET /api/usernames/available?username=...` endpoint. The authoritative check is
inside `PATCH /api/me`, which serializes case-insensitive reservations with a
transaction-scoped PostgreSQL advisory lock and rejects duplicates with `409`.

A database-level unique index is prepared but **not applied**:

`database/migrations/20261217_unique_profile_username.sql`

Before applying it, check for existing case-insensitive duplicates (read-only):

```sql
SELECT lower(username), count(*)
FROM public.profiles
WHERE username IS NOT NULL
GROUP BY 1
HAVING count(*) > 1;
```

Then review (no writes) and apply only with explicit approval:

```bash
npm run db:apply -- database/migrations/20261217_unique_profile_username.sql
npm run db:apply -- database/migrations/20261217_unique_profile_username.sql --yes
```

## Optional email confirmation (Supabase dashboard)

The frontend supports signing in immediately after registration and shows email
verification status / a resend action in account settings. Mandatory email
confirmation is controlled by Supabase, not this codebase.

To make verification optional, in the Supabase Dashboard open
**Authentication → Sign In / Providers → Email** and disable **Confirm email**.
No production setting is changed automatically by this repository. If
confirmation stays enabled, a new account receives a verification email first;
the chosen username is retained in `user_metadata` and synced to the profile on
the first successful password sign-in.

## CORS

Production/Vercel origins are configured via `CORS_ORIGIN` (exact origins) and
optionally `CORS_ORIGIN_PATTERNS` (HTTPS hostname patterns for previews).

The backend automatically allows only loopback Vite development origins over
HTTP on port `5173`:

- `http://localhost:5173`;
- `http://127.0.0.1:5173`;
- `http://[::1]:5173`.

Private LAN origins are **not** allowed automatically. To test from a phone on
the same network, add the exact LAN origin to `CORS_DEV_ORIGINS` (comma-separated
exact list, HTTP only, Vite port `5173`, no wildcards):

```text
CORS_DEV_ORIGINS=http://192.168.0.103:5173
```

`CORS_DEV_ORIGINS` entries must be canonical HTTP origins using a loopback or
RFC1918 IPv4 host on port `5173`. Other LAN IPs, public IPs, domains, HTTPS,
non-5173 ports, paths, userinfo, non-canonical IP representations and wildcard
entries are rejected at startup. When the local IP changes, update the exact
value in Render Environment manually.

All other origins are rejected with `403` and no CORS headers. Allowed responses
reflect the exact `Origin` (never `*`), allow `Content-Type` and `Authorization`,
and answer `OPTIONS` preflight requests with `204`. The API uses Bearer tokens in
`Authorization` (no cookie authentication), so
`Access-Control-Allow-Credentials` is intentionally not sent.

Render Environment needs the production values in `CORS_ORIGIN`, optional
`CORS_ORIGIN_PATTERNS`, and `CORS_DEV_ORIGINS` only when testing from a phone or
another LAN device.

## Notes

- CORS is configured via `CORS_ORIGIN` / `CORS_ORIGIN_PATTERNS`, `CORS_DEV_ORIGINS`, and built-in loopback Vite origins (see CORS section).
- Frontend files were not changed as part of backend setup.
