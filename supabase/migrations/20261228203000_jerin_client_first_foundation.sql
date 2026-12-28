-- Additive, compatible with the current Jerin release. No email triggers or backfill.
-- The registered-user client_id remains the portal identity, never a CRM id.
CREATE TABLE public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
  email text CHECK (email IS NULL OR (char_length(email) <= 254 AND email ~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')),
  contact_name text CHECK (contact_name IS NULL OR char_length(contact_name) <= 160),
  created_by uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id,id)
);
CREATE INDEX clients_workspace_name_idx ON public.clients(workspace_id, lower(name));
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.clients FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.clients TO authenticated;
GRANT UPDATE (name,email,contact_name) ON public.clients TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clients TO service_role;
CREATE POLICY "Managers read clients" ON public.clients FOR SELECT TO authenticated
  USING (public.can_manage_workspace(workspace_id,(SELECT auth.uid())));
CREATE POLICY "Managers add clients" ON public.clients FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_workspace(workspace_id,(SELECT auth.uid())) AND created_by=(SELECT auth.uid()));
CREATE POLICY "Managers edit clients" ON public.clients FOR UPDATE TO authenticated
  USING (public.can_manage_workspace(workspace_id,(SELECT auth.uid())))
  WITH CHECK (public.can_manage_workspace(workspace_id,(SELECT auth.uid())));
CREATE FUNCTION public.jerin_protect_client_identity() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id THEN
    RAISE EXCEPTION 'Client identity cannot be changed' USING ERRCODE='42501';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER jerin_protect_client_identity BEFORE UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.jerin_protect_client_identity();
REVOKE EXECUTE ON FUNCTION public.jerin_protect_client_identity() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.projects ADD COLUMN client_record_id uuid;
ALTER TABLE public.projects ADD CONSTRAINT projects_client_record_workspace_fkey
  FOREIGN KEY (workspace_id,client_record_id) REFERENCES public.clients(workspace_id,id);
CREATE INDEX projects_workspace_client_record_idx ON public.projects(workspace_id,client_record_id) WHERE client_record_id IS NOT NULL;

-- Avoid project reassignment across tenants and require a manager for CRM linkage.
CREATE FUNCTION public.jerin_protect_project_client_link() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE link_changed boolean;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF NEW.workspace_id IS DISTINCT FROM OLD.workspace_id THEN
      RAISE EXCEPTION 'Project workspace cannot be changed' USING ERRCODE='42501';
    END IF;
    link_changed := NEW.client_record_id IS DISTINCT FROM OLD.client_record_id;
  ELSE
    link_changed := NEW.client_record_id IS NOT NULL;
  END IF;
  IF link_changed AND auth.uid() IS NOT NULL AND coalesce(auth.role(),'') <> 'service_role'
     AND NOT public.can_manage_workspace(NEW.workspace_id,auth.uid()) THEN
    RAISE EXCEPTION 'Only workspace managers can change the client relationship' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER jerin_protect_project_client_link BEFORE INSERT OR UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.jerin_protect_project_client_link();
REVOKE EXECUTE ON FUNCTION public.jerin_protect_project_client_link() FROM PUBLIC, anon, authenticated;

-- Restricted projects remain accessible to workspace managers and explicitly assigned users.
CREATE OR REPLACE FUNCTION public.can_view_project(_project_id uuid,_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.projects p WHERE p.id=_project_id
      AND (public.can_manage_workspace(p.workspace_id,_user_id)
        OR (p.visibility='workspace' AND public.is_workspace_collaborator(p.workspace_id,_user_id))
        OR public.is_project_member(p.id,_user_id)
        OR public.is_project_client(p.id,_user_id))
  );
$$;
CREATE OR REPLACE FUNCTION public.can_contribute_project(_project_id uuid,_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.projects p WHERE p.id=_project_id
      AND public.is_workspace_collaborator(p.workspace_id,_user_id)
      AND (p.visibility='workspace' OR public.can_manage_workspace(p.workspace_id,_user_id)
        OR p.owner_id=_user_id OR public.has_project_role(p.id,_user_id,'owner')
        OR public.has_project_role(p.id,_user_id,'manager') OR public.has_project_role(p.id,_user_id,'member'))
  );
$$;
REVOKE EXECUTE ON FUNCTION public.can_view_project(uuid,uuid), public.can_contribute_project(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_project(uuid,uuid), public.can_contribute_project(uuid,uuid) TO authenticated, service_role;
DROP POLICY "View projects" ON public.projects;
CREATE POLICY "View projects" ON public.projects FOR SELECT TO authenticated
  USING (public.can_manage_workspace(workspace_id,(SELECT auth.uid()))
    OR (visibility='workspace' AND public.is_workspace_collaborator(workspace_id,(SELECT auth.uid())))
    OR (owner_id=(SELECT auth.uid()) AND public.is_workspace_collaborator(workspace_id,(SELECT auth.uid())))
    OR public.can_view_project(id,(SELECT auth.uid())));
DROP POLICY "Project members can view activity" ON public.activity;
CREATE POLICY "Project members can view activity" ON public.activity FOR SELECT TO authenticated
  USING (public.can_contribute_project(project_id,(SELECT auth.uid())));
-- Trigger routines do not need direct API invocation.
DO $$ DECLARE fn regprocedure; BEGIN
  FOR fn IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prorettype='trigger'::regtype
    AND p.proname IN ('log_client_access_activity','log_comment_activity','log_deliverable_activity',
    'log_project_comment_activity','log_project_deliverable_activity','log_project_milestone_activity',
    'log_project_task_activity','notify_deliverable_reviewed','notify_task_assigned','notify_task_assignee_added',
    'protect_workspace_membership','seed_project_labels')
  LOOP EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated',fn); END LOOP;
END $$;

-- Atomic creation is deliberately separate from communication. Future domain events
-- can be inserted inside this transaction only after every project child succeeds.
CREATE FUNCTION public.jerin_create_project(
  _workspace_id uuid, _name text, _description text, _client_id uuid,
  _client_record_id uuid, _start_date timestamptz, _due_date timestamptz,
  _owner_id uuid, _member_ids uuid[], _client_user_ids uuid[], _plan_items jsonb
) RETURNS SETOF public.projects LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  actor uuid := auth.uid();
  owner_user uuid := coalesce(_owner_id,auth.uid());
  created public.projects%ROWTYPE;
  item jsonb;
  offset_days integer;
  item_due timestamptz;
  task_position integer := 0;
BEGIN
  IF actor IS NULL OR NOT public.is_workspace_collaborator(_workspace_id,actor) THEN
    RAISE EXCEPTION 'Workspace access denied' USING ERRCODE='42501';
  END IF;
  IF NOT public.is_workspace_collaborator(_workspace_id,owner_user)
    OR (owner_user<>actor AND NOT public.can_manage_workspace(_workspace_id,actor)) THEN
    RAISE EXCEPTION 'Invalid project owner' USING ERRCODE='42501';
  END IF;
  IF _client_record_id IS NOT NULL AND NOT public.can_manage_workspace(_workspace_id,actor) THEN
    RAISE EXCEPTION 'Only workspace managers can link a client record' USING ERRCODE='42501';
  END IF;
  IF _client_id IS NOT NULL AND public.get_workspace_role(_workspace_id,_client_id) IS DISTINCT FROM 'client'::public.workspace_role THEN
    RAISE EXCEPTION 'Invalid client portal user' USING ERRCODE='42501';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(coalesce(_member_ids,ARRAY[]::uuid[])) AS member_id
    WHERE NOT public.is_workspace_collaborator(_workspace_id,member_id))
    OR EXISTS (SELECT 1 FROM unnest(coalesce(_client_user_ids,ARRAY[]::uuid[])) AS portal_id
    WHERE public.get_workspace_role(_workspace_id,portal_id) IS DISTINCT FROM 'client'::public.workspace_role) THEN
    RAISE EXCEPTION 'Invalid project participant' USING ERRCODE='42501';
  END IF;
  IF _name IS NULL OR char_length(btrim(_name)) NOT BETWEEN 1 AND 200
     OR char_length(coalesce(_description,''))>5000
     OR (_start_date IS NOT NULL AND _due_date IS NOT NULL AND _due_date<_start_date)
     OR jsonb_typeof(coalesce(_plan_items,'[]'::jsonb))<>'array'
     OR jsonb_array_length(coalesce(_plan_items,'[]'::jsonb))>50 THEN
    RAISE EXCEPTION 'Invalid project details' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.projects(workspace_id,name,description,client_id,client_record_id,start_date,due_date,owner_id,created_by,status,health)
  VALUES(_workspace_id,btrim(_name),nullif(btrim(_description),''),_client_id,_client_record_id,_start_date,_due_date,owner_user,actor,'active','on_track')
  RETURNING * INTO created;

  INSERT INTO public.project_members(workspace_id,project_id,user_id,role)
    SELECT _workspace_id,created.id,owner_user,'owner'
    UNION ALL
    SELECT _workspace_id,created.id,member_id,'member'
      FROM (SELECT DISTINCT unnest(coalesce(_member_ids,ARRAY[]::uuid[])) AS member_id) members
      WHERE member_id<>owner_user
    UNION ALL
    SELECT _workspace_id,created.id,portal_id,'client'
      FROM (SELECT DISTINCT unnest(coalesce(_client_user_ids,ARRAY[]::uuid[]) || CASE WHEN _client_id IS NULL THEN ARRAY[]::uuid[] ELSE ARRAY[_client_id] END) AS portal_id) portals;

  FOR item IN SELECT value FROM jsonb_array_elements(coalesce(_plan_items,'[]'::jsonb)) LOOP
    IF item->>'type' IS NULL OR item->>'type' NOT IN ('task','milestone')
      OR char_length(btrim(coalesce(item->>'title',''))) NOT BETWEEN 1 AND 200
      OR char_length(coalesce(item->>'description',''))>5000 THEN
      RAISE EXCEPTION 'Invalid project plan item' USING ERRCODE='22023';
    END IF;
    offset_days := NULL;
    IF item ? 'due_offset_days' AND item->'due_offset_days' <> 'null'::jsonb THEN
      IF jsonb_typeof(item->'due_offset_days')<>'number' OR item->>'due_offset_days' !~ '^[0-9]+$' THEN
        RAISE EXCEPTION 'Invalid project plan timeline' USING ERRCODE='22023';
      END IF;
      offset_days := (item->>'due_offset_days')::integer;
      IF offset_days>3650 THEN RAISE EXCEPTION 'Invalid project plan timeline' USING ERRCODE='22023'; END IF;
    END IF;
    item_due := CASE WHEN offset_days IS NULL THEN NULL ELSE coalesce(_start_date,now()) + make_interval(days=>offset_days) END;
    IF item->>'type'='milestone' THEN
      INSERT INTO public.milestones(workspace_id,project_id,title,description,due_date,status)
      VALUES(_workspace_id,created.id,btrim(item->>'title'),item->>'description',item_due,'pending');
    ELSE
      INSERT INTO public.tasks(workspace_id,project_id,title,description,status,position,created_by,due_date)
      VALUES(_workspace_id,created.id,btrim(item->>'title'),item->>'description','backlog',task_position,actor,item_due::date);
      task_position := task_position+1;
    END IF;
  END LOOP;
  RETURN QUERY SELECT p.* FROM public.projects p WHERE p.id=created.id;
END $$;
REVOKE EXECUTE ON FUNCTION public.jerin_create_project(uuid,text,text,uuid,uuid,timestamptz,timestamptz,uuid,uuid[],uuid[],jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.jerin_create_project(uuid,text,text,uuid,uuid,timestamptz,timestamptz,uuid,uuid[],uuid[],jsonb) TO authenticated;
