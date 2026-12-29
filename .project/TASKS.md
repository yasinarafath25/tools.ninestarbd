# Tasks and requirement backlog
Legend: `[ ]` pending, `[~]` in progress, `[x]` done with evidence in PROGRESS.md, `[!]` blocked (see BLOCKERS.md).
A phase may start only when every task of the phase it depends on is `[x]` and its gate is recorded in `checkpoints/`.

## 00 Initialization (depends on: none)
- [x] 00.1 Inspect repository and documents
- [x] 00.2 Tracking files and requirement backlog
- [x] 00.3 Deployment boundaries, cost and credential assumptions, toolchain
## 01 Core (depends on 00) — S01 S02 S03 S05 S08 N01 N02 N04 N05 N08
- [x] 01.1 Scaffold app, worker, contracts
- [x] 01.2 Auth, migrations with RLS, private storage
- [x] 01.3 Locales, design system, navigation
- [x] 01.4 Queue and outbox, rate limits, error contracts, CI
## 02 Website Auditor (depends on 01) — W01-W06 S04 S05 S06 N03
- [x] 02.1 Isolated egress and adversarial SSRF tests — W01
- [x] 02.2 HTTP checks — W02 W06
- [x] 02.3 Lighthouse adapter and bounded link checks — W02 W03
- [x] 02.4 Findings, report UI, PDF — W04 S04 S06
- [x] 02.5 Cancel, partial, retry, live authorized smoke — W05 W06
## 03 Business Auditor (depends on 02) — B01-B05
- [x] 03.1 Versioned questionnaire and rules — B01 B03
- [x] 03.2 Scoring and coverage — B02
- [x] 03.3 Recommendations, report, PDF — B04
- [x] 03.4 Tests and answer revisions — B03 B05
## 04 Software Cost Calculator (depends on 03) — C01-C05
- [x] 04.1 Rate card and FX draft configuration — C04
- [x] 04.2 Pure estimate engine — C01 C02 C03
- [x] 04.3 Wizard, report, quote CTA
- [x] 04.4 Rounding and snapshot tests — C04 C05
## 05 Competitor Analyzer (depends on 04) — A01-A05
- [ ] 05.1 Reuse scan engine and quotas — A01 A02 N04
- [ ] 05.2 Aggregation and comparison — A03
- [ ] 05.3 UI and PDF — A05
- [ ] 05.4 Partial failure and authorization tests — A04
## 06 Proposal Generator (depends on 05) — P01-P06
- [ ] 06.1 Clients and drafts — P01
- [ ] 06.2 Owned snapshot import and totals — P02 P03
- [ ] 06.3 Revision publishing and PDF — P04
- [ ] 06.4 Share, revoke, accept — P05 P06
- [ ] 06.5 Isolation and immutability tests — P01 P04
## 07 Leads and admin (depends on 06) — S07 S08
- [ ] 07.1 Consent form and lead lifecycle — S07
- [ ] 07.2 Staff roles, assignment, notes — S08
- [ ] 07.3 Publish pricing, rules, templates — S08
- [ ] 07.4 Aggregate analytics, export, audit — S08
## 08 Integration (depends on 07) — S01-S09
- [ ] 08.1 Dashboard, history, claim, delete — S03 S09
- [ ] 08.2 Cross-tool imports — P02
- [ ] 08.3 Locale, PDF, SEO — S02 S06
- [ ] 08.4 Privacy retention and error flows — S09 N06 N08
## 09 QA and security (depends on 08) — all, N01-N08
- [ ] 09.1 Full requirement traceability
- [ ] 09.2 SSRF, RLS, CSRF, XSS, rate limit, share tests — N05
- [ ] 09.3 Accessibility and responsive review — N01 N02
- [ ] 09.4 Load, queue recovery, backup and restore — N03 N07
- [ ] 09.5 Dependency and secret scan — N05
## 10 Release (depends on 09 and owner approval)
- [ ] 10.1 Owner approval: hosting, domain, pricing, legal copy, credentials, budget
- [ ] 10.2 Staging smoke and migration plan
- [ ] 10.3 Approved production deploy
- [ ] 10.4 Smoke, monitoring, rollback readiness
- [ ] 10.5 Runbook and final handoff
