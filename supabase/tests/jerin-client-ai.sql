-- Synthetic fixture, rollback-only. No model or external calls.
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
 ('d1000000-0000-4000-8000-000000000001','owner-a@example.invalid',now(),'{}'),
 ('d1000000-0000-4000-8000-000000000002','member-a@example.invalid',now(),'{}'),
 ('d1000000-0000-4000-8000-000000000003','owner-b@example.invalid',now(),'{}'),
 ('d1000000-0000-4000-8000-000000000004','portal-a@example.invalid',now(),'{}');
INSERT INTO public.workspaces(id,name,slug,type,owner_id) VALUES
 ('d2000000-0000-4000-8000-000000000001','AI A','ai-fixture-a','agency','d1000000-0000-4000-8000-000000000001'),
 ('d2000000-0000-4000-8000-000000000002','AI B','ai-fixture-b','agency','d1000000-0000-4000-8000-000000000003');
INSERT INTO public.workspace_members(workspace_id,user_id,role,status) VALUES
 ('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001','owner','active'),
 ('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000002','member','active'),
 ('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000004','client','active'),
 ('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000003','owner','active');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true),set_config('request.jwt.claim.role','authenticated',true);
INSERT INTO public.clients(id,workspace_id,name,email,created_at) VALUES
 ('d3000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001','Overdue','a@example.invalid',now()-interval '15 days'),
 ('d3000000-0000-4000-8000-000000000002','d2000000-0000-4000-8000-000000000001','New','b@example.invalid',now()),
 ('d3000000-0000-4000-8000-000000000003','d2000000-0000-4000-8000-000000000001','Finished','c@example.invalid',now()-interval '30 days'),
 ('d3000000-0000-4000-8000-000000000004','d2000000-0000-4000-8000-000000000001','No recorded email','d@example.invalid',now()-interval '8 days');
INSERT INTO public.projects(id,workspace_id,name,owner_id,client_record_id,status,health,due_date) VALUES
 ('d4000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001','Overdue project','d1000000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000001','active','at_risk',now()-interval '1 day'),
 ('d4000000-0000-4000-8000-000000000002','d2000000-0000-4000-8000-000000000001','New project','d1000000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000002','active','on_track',now()+interval '5 days'),
 ('d4000000-0000-4000-8000-000000000003','d2000000-0000-4000-8000-000000000001','Finished project','d1000000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000003','completed','at_risk',now()-interval '5 days'),
 ('d4000000-0000-4000-8000-000000000004','d2000000-0000-4000-8000-000000000001','Existing project','d1000000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000004','active','on_track',now()+interval '5 days');
DO $$ BEGIN
 IF (SELECT count(*) FROM public.jerin_client_attention('d2000000-0000-4000-8000-000000000001'))<>2 THEN RAISE EXCEPTION 'Attention signals incorrect';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.jerin_client_attention('d2000000-0000-4000-8000-000000000001') WHERE client_id='d3000000-0000-4000-8000-000000000001' AND overdue_projects=1 AND risk_projects=1) THEN RAISE EXCEPTION 'Overdue risk calculation incorrect';END IF;
 IF has_function_privilege('authenticated','public.jerin_claim_ai_request(uuid,uuid,text)','EXECUTE') OR has_table_privilege('authenticated','public.jerin_ai_usage','SELECT') THEN RAISE EXCEPTION 'Browser can access AI billing controls'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.jerin_client_attention('d2000000-0000-4000-8000-000000000001')) THEN RAISE EXCEPTION 'Member sees CRM attention';END IF;END $$;
SELECT set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000003',true);
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.jerin_client_attention('d2000000-0000-4000-8000-000000000001')) THEN RAISE EXCEPTION 'Cross-tenant attention leak';END IF;END $$;
RESET ROLE;
SET LOCAL ROLE service_role;
DO $$ DECLARE i integer; BEGIN
 IF public.jerin_claim_ai_request('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000003','client_assistant') THEN RAISE EXCEPTION 'Cross-tenant AI claim allowed';END IF;
 IF public.jerin_claim_ai_request('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000002','client_assistant') THEN RAISE EXCEPTION 'Member accessed client assistant';END IF;
 IF public.jerin_claim_ai_request('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000004','project_plan') THEN RAISE EXCEPTION 'Portal user accessed AI plan';END IF;
 IF NOT public.jerin_claim_ai_request('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000002','project_plan') THEN RAISE EXCEPTION 'Member project planning denied';END IF;
 FOR i IN 1..10 LOOP
  IF NOT public.jerin_claim_ai_request('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001','client_assistant') THEN RAISE EXCEPTION 'AI quota exhausted early';END IF;
 END LOOP;
 IF public.jerin_claim_ai_request('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001','project_plan') THEN RAISE EXCEPTION 'AI quota bypassed via other feature';END IF;
 IF NOT public.jerin_claim_ai_request('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000003','client_assistant') THEN RAISE EXCEPTION 'Other tenant quota incorrectly blocked';END IF;
END $$;
RESET ROLE;
SELECT 'Client attention, cross-tenant privacy, role checks and shared AI quotas passed' AS verification;
