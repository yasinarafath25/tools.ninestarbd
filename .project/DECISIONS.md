# Decisions
| ID | Decision | Reason |
|---|---|---|
| D01 | `docs/` holds copies of the six documents; the top-level originals stay untouched. | CLAUDE.md refers to `docs/`, but the files were delivered at the top level. |
| D02 | The document palette (cream, chocolate, teal) is used. All colors are tokens in one file. | Document 04 is the stated spec. **Open note for the owner:** ninestarbd.com was redesigned to bottle green and red on 2026-12-29; the owner has not said which should win here. |
| D03 | npm, one package with `packages/contracts` and `worker/` as source folders. | Empty repository; npm is installed, pnpm is not. |
| D04 | Local database is real PostgreSQL from the `embedded-postgres` npm package, with a small `auth` schema shim that matches Supabase (`auth.users`, `auth.uid()`, the `anon`/`authenticated`/`service_role` roles). | Docker and Supabase CLI are not installed. RLS is tested on a real Postgres server, not a mock. |
| D05 | Auth sits behind a provider interface: Supabase Auth for staging/production, and a local provider that refuses to start outside `APP_ENV=local`. | No Supabase credentials exist yet. |
| D06 | The database is the source of truth for jobs (outbox, atomic claim, heartbeat). Delivery has two transports: BullMQ/Redis and a PostgreSQL transport used locally. | Redis is not installed. The transport is replaceable without touching job logic. |
| D07 | PDFs are printed by Chromium in the worker from the same React view as the web report. | Correct Bengali and Arabic shaping; web and PDF cannot drift apart. |
| D08 | Provisional prices, FX rates and legal copy are labelled provisional; production refuses rate cards the owner has not approved. | PRD and TRD require owner approval before public release. |
| D09 | Live scans during development target only ninestarbd.com, the owner's site. | W06 allows live smoke only on owned or authorized domains. |
| D10 | The toolkit is added as a new section beside what already exists; nothing existing is removed or changed. Built standalone with a configurable base URL, then joined by link or approved subdomain. | Owner instruction, 2026-12-29: everything that exists stays, these tools are added new. Joining the live site still needs approval. |
| D11 | Website audits always measure afresh; only the Competitor Analyzer reuses results up to 24 hours old, and labels them. | Someone who has just fixed a page needs the new result. Quotas limit the load. |
| D12 | Small lab differences count as equal in comparisons. | A single lab sample varies from run to run, so tiny gaps are not findings. |
| D13 | Scans and prints use separate queue lanes. | Under load, PDFs waited minutes behind scans. |
| D14 | ESLint 9 and TypeScript 6.0 are pinned. | The Next.js lint preset does not support newer majors yet. |
| D15 | Sign-up tells people when an email already has an account. | Clearer for users; attempts are rate limited. Can be made neutral once email confirmation is on. |
| D16 | Replaces D02: the toolkit uses the palette of ninestarbd.com (bottle green, small red touches) instead of the one in document 04. | Owner decision, 2026-12-29. The tools become a section of that site. |
| D17 | First release runs on Vercel without a worker. | Vercel cannot keep a browser running; the owner has not chosen a worker host. Cleanup runs from a daily cron instead. |
| D18 | On Vercel the web app connects as the Supabase `postgres` user through the transaction pooler and drops to `authenticated` or `service_role` in every transaction. | Simplest safe setup for the owner. Separate login roles remain documented in RUNBOOK. |
| D19 | The GitHub repository must be private before the first push. | It was public on 2026-12-30; the code, plan and pricing logic are the owner's business. |
| D20 | The repository is public by owner decision (replaces D19). Commit emails use the GitHub noreply address; see COMMIT_MAP.md. | Owner instruction, 2026-12-30, after being told that code and pricing logic become visible. |
| D21 | Reports open with a dark green cover and use raised rings, bars, meters and donuts; tools are large card buttons with their own jewel color. Depth is decoration only: every shape keeps its true length from zero, all numbers are also text, and unmeasured values stay empty. | Owner request, 2026-12-30: graphical, colorful, premium, with a 3D feel. |
| D22 | Without a worker, scans run inside the web app after the reply is sent, and Google PageSpeed does the browser measurement (needs PAGESPEED_API_KEY). Replaces the "opening soon" state of D17. | Free, no extra server, all 33 measurements work. PDFs still come from the browser print until a worker exists. |
| D23 | No demo examples on the site. The home page starts a real check. | Owner request, 2026-12-30. |
| D24 | The Tools page of ninestarbd.com lists the five tools and links to tools.ninestarbd.com. Deployed 2026-12-30 (Cloudflare Pages 6f8db716); backup in the site folder. | Owner approval, 2026-12-30. |
| D25 | The tools run inside ninestarbd.com/tools/... in a frame between its header and footer. tools.ninestarbd.com sends visitors there (Arabic stays, the main site has none). Only the main site may frame the pages; both sides check the sender of every message. | Owner request, 2026-12-30: no jump to another website. |
