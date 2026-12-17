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
- No auth and no frontend-to-API wiring yet.
