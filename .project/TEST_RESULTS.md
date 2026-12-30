# Test results
Every row is a command that was actually run.

| When (UTC) | Command | Exit | Summary | HEAD |
|---|---|---|---|---|
| 2026-12-28T23:30:35.985Z | `npx vitest run --project integration` | 0 | 16 passed: RLS, two-user isolation, worker identity, rate limiter on real PostgreSQL | e1ea2ec |
| 2026-12-28T23:48:24.747Z | `node scripts/verify.mjs` | 0 | lint, typecheck, unit 6, integration 30, build, e2e 13 passed | 4a6cca0 |
| 2026-12-28T23:48:24.882Z | `npm audit --audit-level=high; npm run scan:secrets` | 0 | 0 vulnerabilities; no secrets in 120 files | 4a6cca0 |
| 2026-12-29T00:05:11.154Z | `node scripts/verify.mjs` | 0 | lint, typecheck, unit 108, integration 34, build, e2e 20 passed | cda9164 |
| 2026-12-29T00:05:11.308Z | `npx tsx scripts/live-smoke.ts https://ninestarbd.com` | 0 | Live authorized scan: 33/33 metrics, Lighthouse perf 66, a11y 100, 1 broken link, 18 s | cda9164 |
| 2026-12-29T00:11:33.547Z | `node scripts/verify.mjs` | 0 | lint, typecheck, unit 119, integration 37, build, e2e 23 passed | e66f132 |
| 2026-12-29T00:27:58.724Z | `node scripts/verify.mjs` | 0 | lint, typecheck, unit 140, integration 42, build, e2e 27 passed (machine under heavy external load) | 292360c |
| 2026-12-29T00:36:28.792Z | `node scripts/verify.mjs` | 0 | lint, typecheck, unit 147, integration 46, build, e2e 31 passed | cb05417 |
| 2026-12-29T00:36:28.980Z | `npx vitest run --project unit competitor` | 0 | 8 passed after adding variation margins to the comparison | cb05417 |
| 2026-12-29T00:49:00.252Z | `node scripts/verify.mjs` | 0 | lint, typecheck, unit 156, integration 55, build, e2e 34 passed | c7369aa |
| 2026-12-29T00:57:19.801Z | `node scripts/verify.mjs` | 0 | lint, typecheck, unit 156, integration 66, build, e2e 37 passed | a8778e8 |
| 2026-12-29T01:13:46.571Z | `node scripts/verify.mjs` | 1 | unit 158, integration 72, lint, build, e2e 41 passed; typecheck failed on generated dev files removed by the parallel build | cf997f3 |
| 2026-12-29T01:13:46.730Z | `npm run typecheck and next build side by side, after a dev run` | 0 | Fixed: separate typecheck config without generated files | cf997f3 |
| 2026-12-29T01:13:46.882Z | `npx tsx scripts/ops-drill.ts` | 0 | p95 64-273 ms at 20 callers; killed worker recovered on attempt 2; backup and restore checksums match | cf997f3 |
| 2026-12-29T01:13:47.028Z | `npm audit --audit-level=high; npm run scan:secrets` | 0 | 0 vulnerabilities; no secrets in 292 files | cf997f3 |
| 2026-12-29T01:17:41.268Z | `unit website+egress, integration audits+competitors, e2e website+competitor, live link check` | 0 | Fixed a false broken-link finding for Cloudflare email placeholders; live site now shows 0 broken links | 4e2a770 |
| 2026-12-29T20:58:36.464Z | `node scripts/verify.mjs (green palette)` | 1 | lint, typecheck, unit 158, integration 72, build passed; e2e stack blocked by an orphaned database from an interrupted run, fixed with per-run folders | b3d0bc8 |
| 2026-12-29T20:58:36.678Z | `npx playwright test` | 1 | 39 passed, 2 comparison tests hit the 140 s limit with 6 workers while the owner's dev server was running | b3d0bc8 |
| 2026-12-29T20:58:36.971Z | `E2E_WORKERS=2 npx playwright test competitor` | 0 | 4 passed, 37 s per comparison; default workers lowered to 4 | b3d0bc8 |
| 2026-12-29T21:30:43.999Z | `unit, integration, typecheck, lint` | 0 | 159 + 76 passed, including the Supabase setup file run without superuser rights | ff91182 |
| 2026-12-29T21:30:44.458Z | `E2E_WORKERS=3 npx playwright test` | 0 | 41 passed; pages without a worker also checked with axe and printed | ff91182 |
| 2026-12-29T23:19:49.781Z | `lint, typecheck, unit, integration, build, e2e` | 0 | 160 + 76 + 41 passed after the redesign; axe clean, no overflow at 360/768/1440; found and fixed a narrow-phone overflow in the proposal preview | 321ab22 |
| 2026-12-29T23:53:04.977Z | `unit, integration, e2e; real scans of ninestarbd.com and tools.ninestarbd.com in the hosted setup` | 0 | 160 + 77 + 41 passed; website report 18 s with 33/33 measured, comparison 14 s | 5f05416 |
| 2026-12-30T00:07:34.734Z | `live check of ninestarbd.com/tools and tools.ninestarbd.com` | 0 | Main site pages answer 200, five tool links work, address is handed over; scans wait for PAGESPEED_API_KEY in Vercel | 99d809e |
| 2026-12-30T00:40:34.970Z | `unit, integration, e2e; both sites together: scan, report, reload, back, confirm, sign-in, proposal, share, phone` | 0 | 162 + 77 + 42 passed; journey inside the main site passed locally; not published yet | b3c773f |
| 2026-12-30T01:05:29.993Z | `unit, integration, e2e; admin panel and toolkit together` | 0 | 163 + 87 + 42 passed; panel journey passed locally; not published, migration 0004 not applied to production | 8d4c6fc |
| 2026-12-30T02:19:36.191Z | `live: migration 0004, toolkit, admin panel` | 0 | Published with owner approval; strangers get 401; panel not opened with the owner's real login | 90b7e25 |
