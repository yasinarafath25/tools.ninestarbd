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
