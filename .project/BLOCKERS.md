# Blockers
None stop local development. Items that need the owner before release:

| Item | Needed for | Safe next action |
|---|---|---|
| Supabase project (URL, public key, server credentials) | Staging/production auth, database, storage | Build and test against local PostgreSQL; contract-test the Supabase adapters |
| Redis for the BullMQ transport | Verifying that transport | Use the PostgreSQL transport; mark BullMQ unverified |
| Docker host for the worker | Container-level egress firewall | Verify application-level egress isolation; mark the container unverified |
| Approval of pricing, FX, legal copy, hosting, domain, budget | Phase 10 | Keep everything labelled provisional |
