# NST Business Intelligence Toolkit — PRD v1.0
Owner: Nine Star Technologies. Product: public business tools and private consulting workspace. All requirements below are proposed implementation baseline, not validated market demand.

## Goals and scope
Provide useful free diagnostics, transparent estimates and actionable reports; convert interested users into consented consulting leads; demonstrate engineering capability. Measure completed reports, completion rate, opt-in leads, qualified consultations and returning users. Do not promise revenue or search rankings. MVP is responsive web, English/Bangla/Arabic (RTL), no payment processing or automated cold outreach. Public tools require no account for basic results; accounts enable private history and proposals. Staff manage pricing, leads and templates. No cross-tenant sharing by default.

## P1 Website Auditor
Input public HTTP(S) URL. Validate and enqueue scan; display progress, cancel and retry. Collect HTTP status, redirect chain, TLS validity, title/meta description, canonical, robots directives, headings, image alt presence, security headers and bounded same-origin broken links. Lighthouse mobile lab performance/accessibility/SEO/best practices via isolated worker or PageSpeed provider. Report evidence, timestamp, coverage, limitations, severity and remediation; PDF and consented consultation CTA. Do not claim penetration testing, actual ranking or full accessibility compliance. Missing metrics remain unavailable.

## P2 Business Auditor
Questionnaire: industry, region, size band, website, customer acquisition, sales, inventory, accounting, customer support, security/backups and automation. Each applicable answer maps to 0–4 maturity; allow unknown and not applicable. Score = 100 × sum earned weighted points / sum maximum applicable answered points; show coverage and suppress score below 60% answered weight. Equal domain weights initially, versioned. Recommend relevant solutions (website, CRM, POS, booking, inventory, automation) using explicit rules, with rationale, priorities and editable estimate ranges. Self-reported, not verified business facts. Report and optional consultation.

## P3 Software Cost Calculator
Project type website/ecommerce/mobile/custom; features, platforms, integrations, design, complexity, localization, maintenance. Admin versioned rate card with hours ranges per feature, hourly rates and contingency. Output low/high cost, assumptions, exclusions, recurring fees and timeline range based on configured team capacity. Currency USD/BDT/IQD via explicit dated configured rates; no live FX claims. Not binding quote. Save estimate and request quote.

## P4 Competitor Analyzer
Primary URL plus up to three public competitor URLs. Reuse P1 scan engine and same profile/version; compare only comparable metrics with timestamps. Highlight observed differences, not invented traffic, revenue or keyword rankings. Handle partial failures per site. Recommendations based on evidence. Export comparative report.

## P5 Proposal Generator
Authenticated private workspace. Create client/project, import owned reports/estimates as snapshots, edit problems, scope, exclusions, deliverables, milestones, pricing, payment terms and validity. Draft preview, immutable published revisions, PDF, optional revocable expiring share link and acceptance record for exact revision. Acceptance is acknowledgement, not a claim of legally binding e-signature. No automatic email sending. Staff templates; users can edit their own proposals.

## Lead and admin
Separate optional contact consent, name/email/business/message and selected report reference; report usable without consent. Staff lead stages NEW/CONTACTED/QUALIFIED/WON/LOST; notes, assignment, export restricted to authorized staff. Admin pricing/templates and aggregate metrics; no unrestricted customer data access. No marketing subscription by default.

## Release acceptance
All five tools work end-to-end with real inputs; no fake production results; privacy and security gates pass; reports readable in all languages; documented operating costs and limits. Future: subscriptions, agency workspaces, additional integrations after validation.
