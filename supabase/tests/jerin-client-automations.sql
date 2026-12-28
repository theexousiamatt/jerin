-- Synthetic workspaces: no email transport; rollback by isolated test runner.
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
 ('c1000000-0000-4000-8000-000000000001','owner-a@example.invalid',now(),'{}'),
 ('c1000000-0000-4000-8000-000000000002','member-a@example.invalid',now(),'{}'),
 ('c1000000-0000-4000-8000-000000000003','owner-b@example.invalid',now(),'{}'),
 ('c1000000-0000-4000-8000-000000000004','portal-a@example.invalid',now(),'{}');
INSERT INTO public.workspaces(id,name,slug,type,owner_id) VALUES
 ('c2000000-0000-4000-8000-000000000001','Automation A','auto-fixture-a','agency','c1000000-0000-4000-8000-000000000001'),
 ('c2000000-0000-4000-8000-000000000002','Automation B','auto-fixture-b','agency','c1000000-0000-4000-8000-000000000003');
INSERT INTO public.workspace_members(workspace_id,user_id,role,status) VALUES
 ('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','owner','active'),
 ('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002','member','active'),
 ('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000004','client','active'),
 ('c2000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000003','owner','active');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000001',true),set_config('request.jwt.claim.role','authenticated',true);
INSERT INTO public.clients(id,workspace_id,name,email) VALUES('c3000000-0000-4000-8000-000000000001','c2000000-0000-4000-8000-000000000001','Existing','existing@example.invalid');
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.client_email_automation_jobs) THEN RAISE EXCEPTION 'Default automation is not off'; END IF;
 IF has_function_privilege('authenticated','public.jerin_claim_automation(uuid,text,text,text)','EXECUTE') OR has_table_privilege('authenticated','public.client_email_automation_jobs','INSERT') THEN RAISE EXCEPTION 'Browser can claim or insert jobs'; END IF;
END $$;
INSERT INTO public.client_email_automation_rules(workspace_id,kind,enabled) VALUES
 ('c2000000-0000-4000-8000-000000000001','welcome',true),
 ('c2000000-0000-4000-8000-000000000001','kickoff',true),
 ('c2000000-0000-4000-8000-000000000001','completion',true);
INSERT INTO public.client_email_automation_rules(workspace_id,kind,enabled) VALUES('c2000000-0000-4000-8000-000000000001','welcome',true) ON CONFLICT(workspace_id,kind) DO UPDATE SET workspace_id=excluded.workspace_id,kind=excluded.kind,enabled=excluded.enabled;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.client_email_automation_jobs) THEN RAISE EXCEPTION 'Enabling rules backfilled existing clients'; END IF;
END $$;
INSERT INTO public.clients(id,workspace_id,name,email) VALUES
 ('c3000000-0000-4000-8000-000000000002','c2000000-0000-4000-8000-000000000001','New','new@example.invalid'),
 ('c3000000-0000-4000-8000-000000000003','c2000000-0000-4000-8000-000000000001','No email',NULL),
 ('c3000000-0000-4000-8000-000000000004','c2000000-0000-4000-8000-000000000001','Changed','old@example.invalid'),
 ('c3000000-0000-4000-8000-000000000005','c2000000-0000-4000-8000-000000000001','Suppressed','suppressed@example.invalid');
INSERT INTO public.projects(id,workspace_id,name,owner_id,client_record_id,status) VALUES
 ('c4000000-0000-4000-8000-000000000001','c2000000-0000-4000-8000-000000000001','First project','c1000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000002','active'),
 ('c4000000-0000-4000-8000-000000000002','c2000000-0000-4000-8000-000000000001','Internal project','c1000000-0000-4000-8000-000000000001',NULL,'active'),
 ('c4000000-0000-4000-8000-000000000003','c2000000-0000-4000-8000-000000000001','Completing project','c1000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000002','active');
UPDATE public.projects SET status='completed' WHERE id='c4000000-0000-4000-8000-000000000003';
UPDATE public.projects SET status='active' WHERE id='c4000000-0000-4000-8000-000000000003';
UPDATE public.projects SET status='completed' WHERE id='c4000000-0000-4000-8000-000000000003';
UPDATE public.clients SET email='changed@example.invalid' WHERE id='c3000000-0000-4000-8000-000000000004';
DO $$ BEGIN
 IF (SELECT count(*) FROM public.client_email_automation_jobs WHERE kind='welcome')<>4 THEN RAISE EXCEPTION 'Wrong welcome event count'; END IF;
 IF (SELECT count(*) FROM public.client_email_automation_jobs WHERE kind='kickoff')<>2 THEN RAISE EXCEPTION 'Wrong kickoff event count'; END IF;
 IF (SELECT count(*) FROM public.client_email_automation_jobs WHERE kind='completion')<>1 THEN RAISE EXCEPTION 'Recompletion duplicated event'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.client_email_automation_jobs WHERE client_id='c3000000-0000-4000-8000-000000000003' AND status='skipped' AND reason='missing_email') THEN RAISE EXCEPTION 'Missing email not skipped'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000002',true);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.client_email_automation_rules) OR EXISTS(SELECT 1 FROM public.client_email_automation_jobs) THEN RAISE EXCEPTION 'Member sees jobs/rules'; END IF;
 BEGIN INSERT INTO public.client_email_automation_rules(workspace_id,kind,enabled) VALUES('c2000000-0000-4000-8000-000000000002','welcome',true);
 RAISE EXCEPTION 'Member enabled rule'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000004',true);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.client_email_automation_jobs) THEN RAISE EXCEPTION 'Portal account sees automation jobs'; END IF;END $$;
SELECT set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000003',true);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.client_email_automation_jobs) OR EXISTS(SELECT 1 FROM public.client_email_automation_rules) THEN RAISE EXCEPTION 'Cross-tenant automation access'; END IF; END $$;
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claim.role','service_role',true);
INSERT INTO public.suppressed_emails(email,reason) VALUES('suppressed@example.invalid','unsubscribe');
DO $$ DECLARE j uuid; d jsonb; BEGIN
 SELECT id INTO j FROM public.client_email_automation_jobs WHERE kind='welcome' AND client_id='c3000000-0000-4000-8000-000000000002';
 d:=public.jerin_claim_client_email('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000002',NULL,'c5000000-0000-4000-8000-000000000001','welcome','new@example.invalid','Welcome','Hi','Automation A');
 IF d->>'state'<>'automation_pending' THEN RAISE EXCEPTION 'Manual/automatic duplicate not blocked: %',d;END IF;
 d:=public.jerin_claim_automation(j,'Welcome','Hi','Automation A');
 IF d->>'state'<>'claimed' THEN RAISE EXCEPTION 'Worker claim failed: %',d;END IF;
 d:=public.jerin_claim_automation(j,'Welcome','Hi','Automation A');
 IF d->>'state'<>'busy' THEN RAISE EXCEPTION 'Worker duplicate claim: %',d;END IF;
 IF NOT public.jerin_finish_automation(j,'sent') THEN RAISE EXCEPTION 'Failed to finish automation';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.client_email_automation_jobs a JOIN public.client_email_history h ON a.history_id=h.id WHERE a.id=j AND a.status='sent' AND h.status='sent') THEN RAISE EXCEPTION 'Email history inconsistent';END IF;
 SELECT id INTO j FROM public.client_email_automation_jobs WHERE kind='welcome' AND client_id='c3000000-0000-4000-8000-000000000004';
 d:=public.jerin_claim_automation(j,'Welcome','Hi','Automation A');
 IF d->>'reason'<>'recipient_changed' THEN RAISE EXCEPTION 'Changed recipient email allowed: %',d;END IF;
 SELECT id INTO j FROM public.client_email_automation_jobs WHERE kind='welcome' AND client_id='c3000000-0000-4000-8000-000000000005';
 d:=public.jerin_claim_automation(j,'Welcome','Hi','Automation A');
 IF d->>'reason'<>'suppressed' THEN RAISE EXCEPTION 'Suppression ignored: %',d;END IF;
 SELECT id INTO j FROM public.client_email_automation_jobs WHERE kind='kickoff' AND project_id='c4000000-0000-4000-8000-000000000003';
 d:=public.jerin_claim_automation(j,'Kickoff','Hi','Automation A');
 IF d->>'reason'<>'project_changed' THEN RAISE EXCEPTION 'Kickoff sent for completed project: %',d;END IF;
 SELECT id INTO j FROM public.client_email_automation_jobs WHERE kind='kickoff' AND project_id='c4000000-0000-4000-8000-000000000001';
 d:=public.jerin_claim_automation(j,'Kickoff','Hi','Automation A');
 IF d->>'state'<>'claimed' THEN RAISE EXCEPTION 'Project claim failed: %',d;END IF;
 UPDATE public.client_email_automation_jobs SET updated_at=now()-interval '11 minutes' WHERE id=j;
 PERFORM public.jerin_reconcile_automations();
 IF NOT EXISTS(SELECT 1 FROM public.client_email_automation_jobs WHERE id=j AND status='uncertain') THEN RAISE EXCEPTION 'Stale claim not marked uncertain';END IF;
 d:=public.jerin_claim_automation(j,'Kickoff','Hi','Automation A');
 IF d->>'state'<>'busy' THEN RAISE EXCEPTION 'Uncertain send retried';END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000001',true),set_config('request.jwt.claim.role','authenticated',true);
UPDATE public.client_email_automation_rules SET enabled=false WHERE workspace_id='c2000000-0000-4000-8000-000000000001' AND kind='completion';
UPDATE public.client_email_automation_rules SET enabled=true WHERE workspace_id='c2000000-0000-4000-8000-000000000001' AND kind='completion';
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.client_email_automation_jobs WHERE kind='completion' AND status='skipped' AND reason='rule_disabled') THEN RAISE EXCEPTION 'Disable/re-enable did not cancel queued event';END IF;
END $$;
RESET ROLE;
SELECT 'Opt-in lifecycle events, queue security, suppression, idempotency, cancellation and uncertain delivery passed' AS verification;
