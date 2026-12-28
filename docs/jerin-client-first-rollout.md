# Jerin client-first rollout • phase 1

Baseline: production release 1b9662c (codex/jerin-rebrand). Production artifact branch is intentionally untouched.

## Phase 1
- Client records are workspace-owned and independent of account invitations; primary email and contact person are optional.
- Owners/managers can view and edit client records. Members retain existing internal project workflows. No client account auto-creation or email send.
- Projects retain legacy client_id and use a separate nullable client_record_id with a composite tenant foreign key.
- Project creation becomes a single transaction (project, membership, AI plan items). Existing project stages continue to be supplied by existing database triggers.
- Restricted projects are visible to managers and assigned people; unassigned collaborators cannot read/contribute to restricted projects through the revised project helpers. Additional review is needed for generic activity logs, AI plan policies, public RPC authorization, and provider configuration.

## Release gate
1. Run the isolated GitHub verification workflow, including PGlite tests, strict app TypeScript checks, frontend tests and build. No production credentials are used.
2. Review live database migration history and backup capability; take a verified backup before migration.
3. Test migration in a disposable staging database, including existing project creation, legacy invitations, duplication, client list and mobile flow.
4. Apply the additive migration to the verified active Jerin project only after approval. Deploy the duplicate-project function and verified frontend together; older frontend writes are still supported during the migration window.
5. Confirm tenant isolation, project creation, no duplicate records, and no automatic email sends. If the frontend must be rolled back, restore the previous artifact; do not drop client tables with data.

## Following phases
- Multiple client contacts, notes and client-level files.
- Business identity, template editor, verified senders, manual client email and delivery history.
- Durable domain event/outbox, scheduling and disabled-by-default automation rules. Never replay legacy project/client events as customer communications.
- AI assistance with permission-aware context and explicit approval for consequential actions.

No authentication settings, provider secrets, live database rows, or hosting deployments are altered by this branch.
