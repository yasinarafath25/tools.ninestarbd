# SRS v1.0
Normative IDs below map to PRD P1–P5. MUST means release requirement. Each feature requires positive, negative and authorization tests.

## Shared requirements
S01 Public landing, tools index, individual tool pages, privacy/terms and contact. S02 locale switch EN/BN/AR persists; RTL and localized numbers/dates; canonical and hreflang. S03 authenticated history, delete own reports, private by default. Anonymous report access via high-entropy token stored hashed server-side, expiry 24h; claim only with valid token. S04 reports have source type measured/self_reported/estimated/unavailable/demo, timestamp, engine/rules version, evidence and limitations. S05 job state queued/running/succeeded/partial/failed/canceled; retry bounded; polling with backoff; no duplicate charge/work on repeated submission. S06 PDF export authorized, accessible text, correct scripts and page breaks. S07 optional consent lead submission; server validates and throttles. S08 admin roles enforced server-side and DB; audit sensitive actions. S09 user deletion and retention jobs; logs redact tokens and PII.

## P1 acceptance
W01 valid public URL creates job; malformed, credentialed, non-http, private/reserved IP and unsafe redirect rejected. W02 inspect final page and bounded links; each metric includes evidence or unavailable reason. W03 Lighthouse failure yields partial report, never fabricated score. W04 severity rules deterministic, versioned; security headers described as configuration findings only. W05 cancellation/timeout yields terminal state. W06 fixture pages cover missing title, broken links, redirects, inaccessible page, timeout; live smoke only on owned/authorized domain.

## P2 acceptance
B01 required industry and region, size optional; questionnaire validates enumerated answers. B02 unknown excluded from earned/maximum and coverage numerator; N/A excluded from applicable denominator; zero denominator returns unavailable. B03 versioned weights and recommendation rules; test all-zero/all-max/mixed/unknown/N/A. B04 report explains why each recommendation follows from answers. B05 edit answers creates new report version.

## P3 acceptance
C01 supported project type and valid compatible features; no negative quantities. C02 server computes integer minor-unit money; low <= high; feature hours × rate plus explicit contingency; recurring costs separate. C03 timeline = ceil(hours / configured weekly productive capacity), range, dependencies caveat. C04 snapshot rate card, FX date, currency and inputs; changing pricing never changes old estimate. C05 test zero, boundary, rounding, incompatible features and missing FX; no estimate when required rates absent.

## P4 acceptance
A01 1 primary + 1–3 distinct normalized competitors; shared W01 security. A02 same engine profile, freshness window 24h; stale result labeled or rescanned. A03 compare only available matching units/profile; no ranking for unavailable values. A04 one failed competitor does not discard others; partial report clearly labeled. A05 compare table and PDF include provenance.

## P5 acceptance
P01 authenticated owner CRUD drafts; other user denied. P02 import only accessible snapshots, no mutation of source. P03 totals calculated server-side, currency consistent; discount/tax validated; no implicit tax advice. P04 publish immutable revision; edit creates draft; PDF tied to revision. P05 share token random hashed, expiry/revocation, no search indexing; acceptance records exact revision, explicit confirmation, timestamp and supplied name. P06 duplicate acceptance idempotent; revoked/expired links denied.

## Nonfunctional targets
N01 WCAG 2.2 AA target; keyboard, focus, labels, contrast, screen-reader errors, reduced motion. N02 responsive 360/768/1440 px, no horizontal overflow except labeled data tables. N03 p95 normal API target <500ms excluding jobs, measured in staging; scan deadline 120s, bounded resources. N04 rate limits configurable, initial anonymous 3 scans/hour/IP and authenticated 10/hour/user, competitor consumes per URL; respect robots and access restrictions. N05 no secrets in client/repo; TLS, secure cookies, CSRF/origin checks for cookie writes, CSP, escaping, least privilege. N06 retention defaults anonymous 24h, saved reports 180d, leads 365d after last activity, logs 30d; configurable subject to legal review. N07 backup/restore tested; error monitoring without PII. N08 all failures actionable; no endless spinner; test missing provider credentials.
