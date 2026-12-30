# Release and operations runbook
Status: **not deployed**. Phase 10 waits for the owner. Nothing below has been run against a hosted environment.

## Owner decisions
| Topic | State |
|---|---|
| Address | `tools.ninestarbd.com` (2026-12-30) |
| Web hosting | Vercel (2026-12-30) |
| Worker hosting | Open. Until then `WORKER_ENABLED=false`: Website Auditor and Competitor Analyzer say "opening soon" and reports are printed by the browser |
| Tools | Free for everyone |
| Hourly rate | USD 10 to 80. Hours per item and contingency still need the owner's look, then approval in Admin |
| Exchange rate | USD to BDT only, 125.34 dated 2026-12-28; update in Admin |
| Terms | To be added to the terms page of ninestarbd.com; text awaits approval |
| Colors | Green of ninestarbd.com |

The short path without a worker is in `SETUP_BN.md`. The steps below are the full version with separate database roles.

## First deployment
1. Create separate staging and production Supabase projects with email confirmation on, and a **private** bucket named as in `STORAGE_BUCKET`.
2. `ADMIN_DATABASE_URL=... npm run db:migrate` (without `--local`; the local auth shim must never touch Supabase).
3. Create the login role for the web app: `create role nst_web login noinherit password '...'; grant anon, authenticated, service_role to nst_web;` and let the worker log in: `alter role nst_worker login password '...';`.
4. Set the variables from `.env.example` at each host. The app refuses to start when one is missing. `TRUSTED_IP_HEADER` must name a header that the host sets itself and visitors cannot forge (`x-real-ip` on Vercel).
5. Load the default drafts with `seedDrafts` from `scripts/seed-dev.ts` (never `seedDev`), review them in Admin and publish. Tick owner approval on the rate card only when it is true.
6. Build the worker image from `worker/Dockerfile`. Its network must block private, link-local and metadata ranges as a second wall behind the application proxy. The browser's sandbox needs the host to allow user namespaces; do not turn the sandbox off.
7. Staging smoke: each tool without an account, a proposal kept in the browser with a site you own, PDF in three languages, share and accept, admin roles, `/api/health`. Then repeat the go-live decision with the owner.

## Rollback
Redeploy the previous web and worker versions. Migrations only add; fix forward with a new migration. Restore from backup only for data loss.

## Watch
`/api/health` (alert when it is not 200 or `oldestQueuedSeconds` passes 120), log events `api.failed`, `job.crashed`, `worker.reconciled`, `isolation.unverified`. Logs carry no names, emails or tokens.

## Common problems
| Sign | Do |
|---|---|
| Speed scores say the measuring browser was not safe | Check Chrome is installed and look for `isolation.probe` in the worker log. Scans stay useful without scores. |
| Calculator says no approved rate card | Publish an owner-approved card. |
| Jobs stay queued | Restart the worker; queued work is kept and lost work is retried within a minute. |
| Suspected leak of `TOKEN_HASH_SECRET` | Replace it. All share links, anonymous reports and file links stop working; accounts are unaffected. |
