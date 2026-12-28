# Test results
Every row is a command that was actually run.

| When (UTC) | Command | Exit | Summary | HEAD |
|---|---|---|---|---|
| 2026-12-28T23:30:35.985Z | `npx vitest run --project integration` | 0 | 16 passed: RLS, two-user isolation, worker identity, rate limiter on real PostgreSQL | e1ea2ec |
| 2026-12-28T23:48:24.747Z | `node scripts/verify.mjs` | 0 | lint, typecheck, unit 6, integration 30, build, e2e 13 passed | 4a6cca0 |
| 2026-12-28T23:48:24.882Z | `npm audit --audit-level=high; npm run scan:secrets` | 0 | 0 vulnerabilities; no secrets in 120 files | 4a6cca0 |
