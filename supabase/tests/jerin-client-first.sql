-- Isolated synthetic fixture. The test runner wraps this file in BEGIN/ROLLBACK.
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
 ('a1000000-0000-4000-8000-000000000001','jerin-owner-a@example.invalid',now(),'{}'),
 ('a1000000-0000-4000-8000-000000000002','jerin-member-a@example.invalid',now(),'{}'),
 ('a1000000-0000-4000-8000-000000000003','jerin-client-a@example.invalid',now(),'{}'),
 ('a1000000-0000-4000-8000-000000000004','jerin-owner-b@example.invalid',now(),'{}');
INSERT INTO public.workspaces(id,name,slug,type,owner_id) VALUES
 ('a2000000-0000-4000-8000-000000000001','Jerin fixture A','jerin-test-a','agency','a1000000-0000-4000-8000-000000000001'),
 ('a2000000-0000-4000-8000-000000000002','Jerin fixture B','jerin-test-b','agency','a1000000-0000-4000-8000-000000000004');
INSERT INTO public.workspace_members(workspace_id,user_id,role,status) VALUES
 ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','owner','active'),
 ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000002','member','active'),
 ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000003','client','active'),
 ('a2000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000004','owner','active');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000004',true),set_config('request.jwt.claim.role','authenticated',true);
INSERT INTO public.clients(id,workspace_id,name,email) VALUES
 ('a3000000-0000-4000-8000-000000000002','a2000000-0000-4000-8000-000000000002','Other tenant','other-client@example.invalid');
SELECT set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
INSERT INTO public.clients(id,workspace_id,name,email) VALUES
 ('a3000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','Independent client','customer@example.invalid');
DO $$ DECLARE created_id uuid; BEGIN
 IF (SELECT count(*) FROM public.clients WHERE id IN ('a3000000-0000-4000-8000-000000000001','a3000000-0000-4000-8000-000000000002'))<>1 THEN RAISE EXCEPTION 'Client tenant read isolation failed'; END IF;
 IF EXISTS (SELECT 1 FROM public.profiles WHERE email='customer@example.invalid') THEN RAISE EXCEPTION 'Client creation created a portal account'; END IF;
 BEGIN
  INSERT INTO public.projects(workspace_id,name,owner_id,client_record_id)
  VALUES('a2000000-0000-4000-8000-000000000001','Cross tenant forbidden',auth.uid(),'a3000000-0000-4000-8000-000000000002');
  RAISE EXCEPTION 'Cross-tenant client linkage allowed';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 SELECT id INTO created_id FROM public.jerin_create_project(
  'a2000000-0000-4000-8000-000000000001','CRM fixture',NULL,NULL,
  'a3000000-0000-4000-8000-000000000001','2026-12-29','2027-01-10',auth.uid(),
  ARRAY[]::uuid[],ARRAY[]::uuid[],'[{"type":"task","title":"Test task","due_offset_days":2}]'::jsonb);
 IF created_id IS NULL THEN RAISE EXCEPTION 'Project creation failed'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.projects WHERE id=created_id AND client_record_id='a3000000-0000-4000-8000-000000000001' AND client_id IS NULL) THEN RAISE EXCEPTION 'CRM link is incorrect'; END IF;
 IF (SELECT count(*) FROM public.project_members WHERE project_id=created_id AND user_id=auth.uid())<>1 THEN RAISE EXCEPTION 'Missing owner membership'; END IF;
 IF (SELECT count(*) FROM public.tasks WHERE project_id=created_id AND due_date='2026-12-31')<>1 THEN RAISE EXCEPTION 'Plan item missing or date incorrect'; END IF;
 INSERT INTO public.milestones(workspace_id,project_id,title,status)
 VALUES('a2000000-0000-4000-8000-000000000001',created_id,'QA manual milestone','pending');
 BEGIN
  INSERT INTO public.milestones(workspace_id,project_id,title)
  VALUES('a2000000-0000-4000-8000-000000000002',created_id,'Mismatched workspace');
  RAISE EXCEPTION 'Cross-tenant milestone workspace allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.milestones SET status='completed',completed=true,completed_at=now() WHERE project_id=created_id AND title='QA manual milestone';
 IF NOT EXISTS(SELECT 1 FROM public.milestones WHERE project_id=created_id AND title='QA manual milestone' AND status='completed') THEN RAISE EXCEPTION 'Manual milestone completion failed'; END IF; 
 UPDATE public.projects SET visibility='restricted' WHERE id=created_id;
 IF EXISTS (SELECT 1 FROM public.project_members WHERE project_id=created_id AND role='client') THEN RAISE EXCEPTION 'CRM linkage granted client portal access'; END IF;
 BEGIN
  PERFORM public.jerin_create_project(
  'a2000000-0000-4000-8000-000000000001','Must roll back',NULL,NULL,NULL,NULL,NULL,auth.uid(),
  ARRAY[]::uuid[],ARRAY[]::uuid[],'[{"type":"task","title":"Valid item"},{"type":"task","title":""}]'::jsonb);
  RAISE EXCEPTION 'Invalid plan accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF EXISTS (SELECT 1 FROM public.projects WHERE name='Must roll back') THEN RAISE EXCEPTION 'Partial project remains'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000002',true);
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM public.clients WHERE workspace_id='a2000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Ordinary member sees private CRM records'; END IF;
 IF EXISTS (SELECT 1 FROM public.projects WHERE name='CRM fixture') THEN RAISE EXCEPTION 'Unassigned member sees restricted project'; END IF;
 IF EXISTS (SELECT 1 FROM public.tasks WHERE title='Test task') THEN RAISE EXCEPTION 'Unassigned member sees restricted task'; END IF;
 BEGIN
  INSERT INTO public.clients(workspace_id,name) VALUES('a2000000-0000-4000-8000-000000000001','Unauthorized client');
  RAISE EXCEPTION 'Member can create CRM client';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF NOT EXISTS (SELECT 1 FROM public.jerin_create_project('a2000000-0000-4000-8000-000000000001','Internal fixture',NULL,NULL,NULL,NULL,NULL,auth.uid(),ARRAY[]::uuid[],ARRAY[]::uuid[],'[]'::jsonb)) THEN RAISE EXCEPTION 'Internal project creation failed'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000003',true);
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM public.clients WHERE workspace_id='a2000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Portal account sees CRM records'; END IF;
 IF EXISTS (SELECT 1 FROM public.projects WHERE name='CRM fixture') THEN RAISE EXCEPTION 'Unassigned portal account sees CRM project'; END IF;
END $$;
RESET ROLE;
SELECT 'Jerin CRM, tenant isolation, restricted project and atomic create checks passed' AS verification;
