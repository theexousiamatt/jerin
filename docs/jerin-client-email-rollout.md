# Phase 2 — client experience emails

Development branch only. Apply the CRM foundation migration first. The second migration adds workspace-owned brand settings and templates, plus an append-only client-facing email history (readable by managers only). The service-only claim/finish routines share the existing SMTP rate limit, suppression list and delivery tracking. No event listeners, scheduled tasks, or emails run on historical clients or newly created records automatically.

## Release gate
- Verify both migrations against a staging Supabase project with production-compatible auth/storage and SMTP credentials. Review RLS and database advisors.
- Deploy send-client-email with JWT verification enabled. Keep JERIN_CLIENT_EMAIL_ENABLED unset/false until explicitly ready for an authorized test.
- Configure the existing SMTP_USER, SMTP_PASSWORD and SMTP_HOST in Edge secrets (never in frontend). Enable JERIN_CLIENT_EMAIL_ENABLED only after permission, then send one consented test email to an owned mailbox. Verify layout, embedded logo, subject/body, suppression, error handling, workspace switching and delivery history on desktop/mobile.
- Verify email sending address is clearly visible and appropriate for businesses. Workspace display name and embedded PNG/JPEG logo are supported; custom From domains and verified Reply-To addresses require a separate future sender identity workflow. SMTP acceptance is NOT proof of inbox delivery.
- In-flight/uncertain records are never automatically resent; review the actual provider history before any new explicit draft. There is no automatic retry or inbound mail sync. The history shows the most recent 50 sends for a client.
- To disable sending immediately, unset JERIN_CLIENT_EMAIL_ENABLED. Keep data and the additive migrations intact; revert the frontend/Edge release independently if necessary.
- Phase 3: event outbox, opt-in automation rules, durable jobs with event-level idempotency and safe handling of uncertain deliveries. No retroactive emails. AI suggestions after lifecycle flow is verified.
