-- Synthetic data only, rolled back by test runner. No SMTP connection.
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
 ('b1000000-0000-4000-8000-000000000001','owner-a@example.invalid',now(),'{}'),
 ('b1000000-0000-4000-8000-000000000002','member-a@example.invalid',now(),'{}'),
 ('b1000000-0000-4000-8000-000000000003','owner-b@example.invalid',now(),'{}');
INSERT INTO public.workspaces(id,name,slug,type,owner_id) VALUES
 ('b2000000-0000-4000-8000-000000000001','Email fixture A','email-fixture-a','agency','b1000000-0000-4000-8000-000000000001'),
 ('b2000000-0000-4000-8000-000000000002','Email fixture B','email-fixture-b','agency','b1000000-0000-4000-8000-000000000003');
INSERT INTO public.workspace_members(workspace_id,user_id,role,status) VALUES
 ('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','owner','active'),
 ('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000002','member','active'),
 ('b2000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000003','owner','active');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000001',true),set_config('request.jwt.claim.role','authenticated',true);
INSERT INTO public.clients(id,workspace_id,name,email) VALUES('b3000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001','Customer','customer@example.invalid');
INSERT INTO public.client_email_brand(workspace_id,sender_name,reply_to) VALUES('b2000000-0000-4000-8000-000000000001','Fixture Brand','reply@example.invalid');
INSERT INTO public.client_email_templates(workspace_id,kind,subject,body) VALUES('b2000000-0000-4000-8000-000000000001','welcome','Hi','Welcome');
DO $$ BEGIN
 IF has_function_privilege('authenticated','public.jerin_claim_client_email(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text)','EXECUTE') THEN RAISE EXCEPTION 'Browser can claim SMTP'; END IF;
 IF has_table_privilege('authenticated','public.client_email_history','INSERT') THEN RAISE EXCEPTION 'Browser can fabricate history'; END IF;
 IF (SELECT count(*) FROM public.client_email_brand)<>1 THEN RAISE EXCEPTION 'Manager cannot read brand';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.client_email_brand WHERE reply_to='reply@example.invalid') THEN RAISE EXCEPTION 'Reply-to not saved'; END IF;
 BEGIN
  UPDATE public.client_email_brand SET reply_to='one@example.invalid,two@example.invalid';
  RAISE EXCEPTION 'Multiple reply-to addresses accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000002',true);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.client_email_brand) OR EXISTS(SELECT 1 FROM public.client_email_templates) THEN RAISE EXCEPTION 'Member can read branding'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claim.role','service_role',true);
DO $$ DECLARE args jsonb; delivery uuid; BEGIN
 args:=public.jerin_claim_client_email('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000003','b3000000-0000-4000-8000-000000000001',NULL,'b4000000-0000-4000-8000-000000000001','welcome','customer@example.invalid','Hi','Welcome','Fixture Brand');
 IF args->>'state'<>'denied' THEN RAISE EXCEPTION 'Cross-tenant claim allowed: %',args; END IF;
 args:=public.jerin_claim_client_email('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001',NULL,'b4000000-0000-4000-8000-000000000001','welcome','wrong@example.invalid','Hi','Welcome','Fixture Brand');
 IF args->>'state'<>'recipient_changed' THEN RAISE EXCEPTION 'Wrong recipient accepted: %',args; END IF;
 args:=public.jerin_claim_client_email('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001',NULL,'b4000000-0000-4000-8000-000000000001','kickoff','customer@example.invalid','Hi','Welcome','Fixture Brand');
 IF args->>'state'<>'denied' THEN RAISE EXCEPTION 'Kickoff without project accepted'; END IF;
 INSERT INTO public.suppressed_emails(email,reason) VALUES('customer@example.invalid','unsubscribe');
 args:=public.jerin_claim_client_email('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001',NULL,'b4000000-0000-4000-8000-000000000001','welcome','customer@example.invalid','Hi','Welcome','Fixture Brand');
 IF args->>'state'<>'suppressed' THEN RAISE EXCEPTION 'Opt-out ignored'; END IF;
 DELETE FROM public.suppressed_emails WHERE email='customer@example.invalid';
 args:=public.jerin_claim_client_email('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001',NULL,'b4000000-0000-4000-8000-000000000001','welcome','customer@example.invalid','Hi','Welcome','Fixture Brand');
 IF args->>'state'<>'claimed' THEN RAISE EXCEPTION 'Cannot claim email: %',args; END IF;
 delivery:=(args->>'id')::uuid;
 args:=public.jerin_claim_client_email('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001',NULL,'b4000000-0000-4000-8000-000000000001','welcome','customer@example.invalid','Hi','Welcome','Fixture Brand');
 IF args->>'state'<>'sending' THEN RAISE EXCEPTION 'Duplicate delivery claim: %',args; END IF;
 IF NOT public.jerin_finish_client_email(delivery,'sent') THEN RAISE EXCEPTION 'Cannot finish claim'; END IF;
 args:=public.jerin_claim_client_email('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001',NULL,'b4000000-0000-4000-8000-000000000001','welcome','customer@example.invalid','Hi','Welcome','Fixture Brand');
 IF args->>'state'<>'sent' THEN RAISE EXCEPTION 'Sent claim reused'; END IF;
 IF (SELECT count(*) FROM public.client_email_history WHERE workspace_id='b2000000-0000-4000-8000-000000000001')<>1 THEN RAISE EXCEPTION 'History duplicated'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.smtp_deliveries d JOIN public.client_email_history h ON h.delivery_id=d.id WHERE h.id=delivery AND h.status='sent' AND d.status='sent') THEN RAISE EXCEPTION 'Delivery history inconsistent';END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000003',true),set_config('request.jwt.claim.role','authenticated',true);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.client_email_history) OR EXISTS(SELECT 1 FROM public.client_email_brand) OR EXISTS(SELECT 1 FROM public.client_email_templates) THEN RAISE EXCEPTION 'Other workspace can read email data'; END IF;
END $$;
RESET ROLE;
SELECT 'Brand, template, history isolation, suppression and idempotency passed' AS verification;
