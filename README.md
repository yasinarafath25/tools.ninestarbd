# NST Business Intelligence Toolkit
Website Auditor, Business Auditor, Software Cost Calculator, Competitor Analyzer and Proposal Generator for Nine Star Technologies, in English, Bangla and Arabic. Specifications are in `docs/`, progress and evidence in `.project/`.

## Run it locally
Needs Node 22.19 or newer and Google Chrome.
```
npm ci
npm run dev
```
This starts a local PostgreSQL server, applies migrations, loads **provisional** rules, prices and exchange rates, and starts the site on http://localhost:3000 with its worker. Data stays in `.local/`.

To open the admin area, create an account on the site, then (with `npm run dev` still running) use the `admin` address from `.local/dev.json`:
```
ADMIN_DATABASE_URL=<address> npx tsx scripts/grant-staff.ts you@example.com admin
```

## Check it
| Command | What it does |
|---|---|
| `npm run verify` | lint, types, unit, integration, build and browser tests |
| `npx tsx scripts/ops-drill.ts` | latency, worker recovery, backup and restore (after a build) |
| `npx tsx scripts/live-smoke.ts <url>` | one real scan; only for sites you own or may check |
| `npm run scan:secrets` | looks for credentials in tracked files |
| `npm run openapi` | rebuilds `docs/openapi.json` |

## Layout
`src/app` pages and API routes, `src/features` one folder per tool with its pure rules, `src/server` data access and authorization, `src/lib` shared code, `packages/contracts` validated types, `worker` scans, PDFs and the queue, `supabase/migrations` schema and row level security. Colors are in one block at the top of `src/app/globals.css`.
