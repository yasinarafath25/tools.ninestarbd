# Requirement traceability
Tests live under `tests/`. U = unit, I = integration on real PostgreSQL, E = browser (production build). All of them run with `npm run verify`; results and commits are in `.project/TEST_RESULTS.md`.

| ID | Evidence | Known limits |
|---|---|---|
| S01 | E shell, admin (contact) | Legal copy is a draft awaiting the owner |
| S02 | E shell, journey; U website (all translations present) | Bengali and Arabic wording not yet read by a professional translator |
| S03 | I audits, rls; E journey | |
| S04 | U website, estimate, competitor; I audits | |
| S05 | I core, competitors; E website | |
| S06 | I audits, proposals; E every tool in three languages; pages inspected by eye | Tagged PDFs; not tested with a screen reader |
| S07 | I admin; E admin | |
| S08 | I rls, admin | |
| S09 | I retention, core, security | |
| W01 | U url-policy, egress; I audits | |
| W02 W03 W04 | U website | |
| W05 | U website; I core, audits; E website | |
| W06 | U website, egress; live scan of ninestarbd.com | |
| B01-B05 | U business; I business; E business | Rules are a draft |
| C01-C05 | U estimate; I estimates; E estimate | Prices and FX are provisional |
| A01-A05 | U competitor; I competitors; E competitor | |
| P01-P06 | U proposal; I proposals, rls; E proposal | |
| N01 | axe WCAG 2.2 AA rules on all page types; keyboard and focus tests | Automated checks do not prove conformance; no assistive-technology session yet |
| N02 | Overflow check at 360, 768 and 1440 px in every E spec | |
| N03 | `scripts/ops-drill.ts`: p95 64 to 273 ms with 20 callers | Measured on this computer, not in staging |
| N04 | I core, competitors, admin, security | |
| N05 | U egress, isolation, adapters; I core, security; E shell (CSP); `npm audit`; secret scan | Container firewall and TLS setup need a host |
| N06 | I retention | Periods need legal review |
| N07 | `scripts/ops-drill.ts`: killed worker, backup and restore with matching checksums | Error alerting needs a hosting choice; hosted backups untested |
| N08 | U website (missing providers), I estimates; E website | |

## Not verified, and why
- Supabase Auth and Storage: adapters pass contract tests against a local stand-in; no project exists yet.
- BullMQ/Redis transport: written, never run; no Redis here. The PostgreSQL transport is the tested one.
- PageSpeed: adapter contract-tested only; no key. Local Lighthouse is the tested provider.
- Docker image and network rules: written, never built; no Docker here.
- GitHub Actions workflow: written, never run; no remote repository.
