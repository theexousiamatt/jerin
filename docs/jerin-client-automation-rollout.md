# Phase 3 — opt-in client email automations
Development branch only. Apply the CRM and email migrations before the automation migration. No rules are enabled and no scheduler is created by the migration. New-client inserts, new-project inserts with a linked CRM client, and real status transitions to completed enqueue only when the corresponding workspace rule is enabled. No backfill. Linking a client to an older project does not cause a kickoff. Completion is once per project, even if re-opened. Internal projects and portal-only relationships do not trigger client email.

## Safety / release sequence
1. Apply all migrations to a staging Supabase project; review security advisors, grants and RLS, run browser tests in two unrelated workspaces. Test rule opt-in and cancellation. The development tests use an isolated Postgres-compatible runtime, not live services.
2. Deploy the new process-client-email-automations Edge Function with its config verify_jwt=false. It accepts POST only and authenticates a dedicated random worker secret (at least 32 characters) compared via fixed-length hashes. It does not accept an end-user JWT or an arbitrary message/recipient. Set JERIN_AUTOMATION_WORKER_SECRET using Supabase Edge secrets; do not put it in the repository. Also deploy updated send-client-email.
3. Keep JERIN_CLIENT_EMAIL_ENABLED and JERIN_EMAIL_AUTOMATIONS_ENABLED unset/false until authorized. Verify sender identity, opt-outs, and manual send on staging using consented test mailboxes; then enable both flags in staging only and test one welcome, kickoff, completion, concurrent invocation, manual-versus-automatic conflict, disabled rule cancellation, and SMTP failure.
4. Only after approval install the scheduled invocation below in the intended project, first with rules off. Use Supabase Vault to store two values named jerin_automation_worker_url (the full HTTPS function URL) and jerin_automation_worker_secret (same random secret as Edge). Create these secrets through the dashboard or approved secret-management workflow; do not paste a secret into source code. The schedule must be installed explicitly, not via schema migration.

Optional scheduler SQL, to run only in an approved staging/live project after setup:

```sql
SELECT cron.schedule('jerin-client-email-automations', '* * * * *', $job$
 SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='jerin_automation_worker_url'),
  headers := jsonb_build_object(
    'Content-Type','application/json',
    'Authorization','Bearer '||(SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='jerin_automation_worker_secret')
  ),
  body := '{}'::jsonb,
  timeout_milliseconds := 120000
 )
 WHERE EXISTS(SELECT 1 FROM vault.decrypted_secrets WHERE name='jerin_automation_worker_url')
   AND EXISTS(SELECT 1 FROM vault.decrypted_secrets WHERE name='jerin_automation_worker_secret');
$job$);
```

Verify cron execution and worker response through logs without exposing secrets. Stop dispatch by unsetting JERIN_EMAIL_AUTOMATIONS_ENABLED and unscheduling the named job (SELECT cron.unschedule('jerin-client-email-automations');). Stopping dispatch does not recall already attempted emails. Disable workspace rules to cancel their queued events. No production scheduler has been installed.

## Delivery contract
The queue is drained up to three jobs per invocation; one-minute scheduling is near-real-time, not instantaneous. Rate limits delay a queued job for five minutes; safe pre-claim reads also retry after five minutes, and events expire after 24 hours. At claim time the database rechecks enabled rule revision, event recipient, current client/project relationship, project status, suppression and previous email history. A queued or attempted automated lifecycle message blocks a concurrent manual send of that same lifecycle; custom manual messages remain available. SMTP acceptance is recorded as accepted, not inbox delivery. A claim commits before SMTP; a failed/uncertain attempt is never automatically retried. Stale claims become uncertain after ten minutes. Rule and automation history are manager-only; the worker uses the current workspace owner as the delivery actor, not the client. Latest saved branding/templates are used at preparation. Recipient changes cause a skip, not a redirect. The sender is still Jerin's configured verified SMTP address with business display name and branding.

## Known launch gates
No live SMTP, pg_cron/pg_net transport or real browser verification was conducted on this branch. Validate latency and volume before adjusting batch size. Per-workspace verified sending addresses, inbound mail sync, bounce webhooks, and AI are separate work.
