# Database and API specification v1.0
## Schema baseline
Postgres UUID primary keys, timestamptz UTC, created_at/updated_at where mutable. All owner IDs reference auth.users; deletion behavior explicit. Use migrations, foreign keys, check constraints and indexes. JSONB payloads validated against versioned Zod contracts; no arbitrary unvalidated payloads.

- profiles(user_id PK, display_name, locale); staff_members(user_id PK, role admin/support, active). Roles writable only by authorized admin service.
- jobs(id, owner_id nullable, anonymous_token_hash nullable, kind, status, input_json, idempotency_key, attempts, heartbeat_at, expires_at, error_code); unique scoped idempotency key; index status/created_at. Exactly one access principal.
- job_outbox(id, job_id unique, dispatched_at, attempts); service only.
- reports(id, job_id nullable, owner_id nullable, anonymous_token_hash nullable, kind, schema_version, engine_version, source_type, status, input_json, result_json, expires_at); immutable result snapshots; owner/time index.
- audit_metrics(id, report_id FK, metric_key, value_json, unit, source_type, evidence_json, measured_at, unavailable_reason); unique report/metric key.
- rule_sets(id, kind, version, config_json, status); unique kind/version; published immutable.
- rate_cards(id, version unique, base_currency, config_json, status); fx_rates(id, base, quote, decimal_rate, effective_at, source_label); published immutable. Feature compatibility and hours ranges in validated config.
- clients(id, owner_id, name, company, email nullable); proposals(id, owner_id, client_id, title, status); proposal_revisions(id, proposal_id, revision_no, state, content_json, currency, total_minor bigint, published_at); unique proposal/revision; published immutable.
- proposal_imports(revision_id, source_report_id nullable, snapshot_json); snapshot retained subject to deletion policy.
- share_links(id, revision_id, token_hash unique, expires_at, revoked_at); acceptance_events(id, revision_id, share_link_id, name, accepted_at, consent_text_version); unique share_link/revision.
- leads(id, report_id nullable, contact_name, email, business, message, consent_at, consent_version, status, assigned_to nullable); lead_notes(id, lead_id, author_id, note); index status/created_at.
- report_files(id, report_id nullable, revision_id nullable, storage_path, expires_at); exactly one parent. audit_events(id, actor_id nullable, action, target_type, target_id, metadata_redacted, created_at).

## RLS and storage
Enable RLS on every exposed table. Owner CRUD only on permitted mutable rows; published reports/revisions read-only for owners. Child access via parent ownership; clients/proposals must share owner. Anonymous data accessed through server token verification, never broad anon SELECT. Staff leads limited by role/assignment; admin config writes audited; staff cannot read private reports without explicit authorized sharing. Service-only jobs/outbox/metrics writes. Private bucket, short-lived signed URLs after authorization. Test two-user isolation, anonymous token expiry, role escalation and direct API access. Delete jobs cascade or redact per retention policy; preserve legally required records only after review.

## API v1
JSON envelope {data,requestId} or {error:{code,message,fieldErrors},requestId}. 400 validation, 401 auth, 403 forbidden, 404 missing/inaccessible, 409 conflict, 429 quota, 503 unavailable. Async POST returns 202 and job ID. Idempotency-Key on create; reject same key with different payload. Cookie writes origin/CSRF protected.
- POST /api/v1/audits {url,locale}; POST /competitors {primaryUrl,competitorUrls,locale}; GET /jobs/:id; POST /jobs/:id/cancel. Authorized owner or anonymous token header.
- POST /business-assessments {industry,region,size,answers,locale}; POST /estimates {projectType,features,complexity,currency,locale}; synchronous validated report response.
- GET /reports/:id; GET /reports (auth, cursor); DELETE /reports/:id; POST /reports/:id/claim; POST /reports/:id/pdf (async if needed).
- POST /clients; GET /clients; PATCH/DELETE /clients/:id. POST /proposals; GET /proposals; GET/PATCH/DELETE /proposals/:id; POST /proposals/:id/import {reportId}; POST /proposals/:id/publish; POST /revisions/:id/pdf; POST /revisions/:id/share {expiresAt}; DELETE /shares/:id. Auth owner only.
- GET /shared/:token; POST /shared/:token/accept {name,confirmed:true}; no indexing, redact token in logs, rate limit.
- POST /leads {name,email,business,message,reportId?,consent:true,consentVersion}; verify report access if supplied. GET /admin/leads; PATCH /admin/leads/:id; POST /admin/leads/:id/notes; admin export with audit.
- GET /pricing (published public config); admin CRUD draft rate cards/rules/templates, publish action with version check; GET /admin/jobs and /admin/metrics.

All endpoints use explicit Zod schemas, bounded strings/arrays, pagination max 100, authorization before resource access, parameterized queries. Report payload includes findings [{key,severity,evidence,recommendation,sourceType}], metrics, coverage, limitations, timestamps and version. Generate OpenAPI from implemented contracts and contract tests; never expose internal errors or credentials.
