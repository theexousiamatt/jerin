# Jerin client-first release
## Staging and scope
Staging: https://jerin-staging.inspirarestudio.com. Isolated Supabase branch: hvnstyscziykayzadnzn; no production records. The staging workflow publishes only to codex/jerin-staging-static. Do not deploy that artifact to production or merge the preview database branch.
## Release gates
- CI: frontend build, component tests, isolated PostgreSQL migration and authorization suites.
- Verify mobile/desktop navigation, sign-in, workspace switching, client creation, client-linked quick projects, branded template preview, send-email offer, and email timeline.
- Verify automation rules are opt-in, client welcome, kickoff and completion are deduplicated, retries and failures visible, tenant isolation across each role.
- Enable provider delivery only with staging-only credentials, consented test recipient, and configured sender. Confirm accepted, delivered, bounce/error behavior. No live email by default.
- Enable AI only with a staging-only provider key, authorisation and quotas. Test summaries, draft-only followups, redaction and failure state.
- Review Supabase advisors and auth settings; resolve or document remaining legacy warnings.
## Production rollout (separate approval)
Back up production, record deployed revision and schema versions; review RLS, production secrets and approved sender domain. Apply the repository migrations in timestamp order (not preview-branch merge); deploy matching functions; smoke-test while providers remain disabled, deploy verified production-targeted frontend. Enable delivery and AI independently only once tests pass. Keep automation scheduling disabled until opt-in rules and consent are verified. Roll back frontend/functions to previous version if needed; prefer a forward database fix rather than destructive rollback.
## Private beta
Invite 5–10 consenting service businesses after approval. Start with Inspirare Studio using test clients. Ask participants to add a client, create a project, preview a welcome/kickoff email, opt into one rule and review their client timeline. Collect feedback about confusion and missing actions. Track time to first client/project/email, completion of onboarding, automation errors, duplicate send attempts, AI usage and qualitative client experience. Review after 7–14 days, fix blockers, then expand. Never contact real customers on behalf of a beta participant without explicit instruction and recipient review.
