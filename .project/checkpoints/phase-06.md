# Phase 06 gate: PASSED
- P01-P06 covered by tests/unit/proposal, tests/integration/{proposals,rls}, tests/e2e/proposal.
- Found and fixed: account deletion could be blocked by the client/proposal foreign key (now NO ACTION, regression test in core.test).
- Implementation commit: 51b2cc6
- Next: phase 07, leads and admin
