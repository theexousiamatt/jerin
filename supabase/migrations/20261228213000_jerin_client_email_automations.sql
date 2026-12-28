-- Opt-in lifecycle rules. Triggers only enqueue; no SMTP or HTTP in transactions.
CREATE TABLE public.client_email_automation_rules (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK (kind IN ('welcome','kickoff','completion')),
 enabled boolean NOT NULL DEFAULT false,
 revision uuid NOT NULL DEFAULT gen_random_uuid(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,kind)
);
CREATE TABLE public.client_email_automation_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 client_id uuid NOT NULL,
 project_id uuid, -- retain event identity even if the project is deleted
 kind text NOT NULL CHECK (kind IN ('welcome','kickoff','completion')),
 rule_revision uuid NOT NULL,
 event_key text NOT NULL UNIQUE,
 recipient_at_event text,
 status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','sent','skipped','failed','uncertain')),
 reason text,
 history_id uuid UNIQUE REFERENCES public.client_email_history(id) ON DELETE SET NULL,
 available_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(workspace_id,client_id) REFERENCES public.clients(workspace_id,id) ON DELETE CASCADE,
 CHECK ((kind='welcome' AND project_id IS NULL) OR (kind IN ('kickoff','completion') AND project_id IS NOT NULL))
);
CREATE INDEX client_email_automation_ready_idx ON public.client_email_automation_jobs(available_at,created_at) WHERE status='queued';
CREATE INDEX client_email_automation_workspace_idx ON public.client_email_automation_jobs(workspace_id,created_at DESC);
CREATE INDEX client_email_automation_client_idx ON public.client_email_automation_jobs(workspace_id,client_id,created_at DESC);
CREATE INDEX client_email_automation_project_idx ON public.client_email_automation_jobs(project_id) WHERE project_id IS NOT NULL;
ALTER TABLE public.client_email_automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_email_automation_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.client_email_automation_rules,public.client_email_automation_jobs FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.client_email_automation_rules,public.client_email_automation_jobs TO authenticated;
GRANT INSERT(workspace_id,kind,enabled),UPDATE(workspace_id,kind,enabled) ON public.client_email_automation_rules TO authenticated;
GRANT ALL ON public.client_email_automation_rules,public.client_email_automation_jobs TO service_role;
CREATE POLICY "Managers read automation rules" ON public.client_email_automation_rules FOR SELECT TO authenticated
 USING(public.can_manage_workspace(workspace_id,(SELECT auth.uid())));
CREATE POLICY "Managers add automation rules" ON public.client_email_automation_rules FOR INSERT TO authenticated
 WITH CHECK(public.can_manage_workspace(workspace_id,(SELECT auth.uid())));
CREATE POLICY "Managers change automation rules" ON public.client_email_automation_rules FOR UPDATE TO authenticated
 USING(public.can_manage_workspace(workspace_id,(SELECT auth.uid()))) WITH CHECK(public.can_manage_workspace(workspace_id,(SELECT auth.uid())));
CREATE POLICY "Managers read automation history" ON public.client_email_automation_jobs FOR SELECT TO authenticated
 USING(public.can_manage_workspace(workspace_id,(SELECT auth.uid())));
CREATE FUNCTION public.jerin_automation_rule_revision() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.workspace_id IS DISTINCT FROM OLD.workspace_id OR NEW.kind IS DISTINCT FROM OLD.kind THEN
  RAISE EXCEPTION 'Automation rule identity cannot change' USING ERRCODE='42501';
 END IF;
 IF NEW.enabled IS DISTINCT FROM OLD.enabled THEN NEW.revision:=gen_random_uuid(); NEW.updated_at:=now(); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER jerin_automation_rule_revision BEFORE UPDATE ON public.client_email_automation_rules
 FOR EACH ROW EXECUTE FUNCTION public.jerin_automation_rule_revision();
REVOKE ALL ON FUNCTION public.jerin_automation_rule_revision() FROM PUBLIC,anon,authenticated;
-- Pending jobs are cancelled by the same transaction when a rule is disabled.
CREATE FUNCTION public.jerin_cancel_disabled_automation() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF OLD.enabled AND NOT NEW.enabled THEN
  UPDATE public.client_email_automation_jobs SET status='skipped',reason='rule_disabled',updated_at=now()
   WHERE workspace_id=NEW.workspace_id AND kind=NEW.kind AND status='queued';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER jerin_cancel_disabled_automation AFTER UPDATE OF enabled ON public.client_email_automation_rules
 FOR EACH ROW EXECUTE FUNCTION public.jerin_cancel_disabled_automation();
REVOKE ALL ON FUNCTION public.jerin_cancel_disabled_automation() FROM PUBLIC,anon,authenticated;
-- Only called by trusted row triggers; unique lifecycle keys prevent reopen/recomplete duplicates.
CREATE FUNCTION public.jerin_enqueue_client_email(_workspace uuid,_client uuid,_project uuid,_kind text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rule public.client_email_automation_rules%ROWTYPE; recipient text;
BEGIN
 SELECT * INTO rule FROM public.client_email_automation_rules WHERE workspace_id=_workspace AND kind=_kind AND enabled;
 IF NOT FOUND THEN RETURN; END IF;
 SELECT lower(btrim(email)) INTO recipient FROM public.clients WHERE id=_client AND workspace_id=_workspace;
 IF NOT FOUND THEN RETURN; END IF;
 INSERT INTO public.client_email_automation_jobs(workspace_id,client_id,project_id,kind,rule_revision,event_key,recipient_at_event,status,reason)
 VALUES(_workspace,_client,_project,_kind,rule.revision,_workspace::text||':'||_kind||':'||coalesce(_project,_client)::text,recipient,
  CASE WHEN recipient IS NULL OR recipient='' THEN 'skipped' ELSE 'queued' END,
  CASE WHEN recipient IS NULL OR recipient='' THEN 'missing_email' END)
 ON CONFLICT(event_key) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.jerin_enqueue_client_email(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.jerin_client_lifecycle_event() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM public.jerin_enqueue_client_email(NEW.workspace_id,NEW.id,NULL,'welcome');
 RETURN NEW;
END $$;
CREATE FUNCTION public.jerin_project_lifecycle_event() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.client_record_id IS NULL OR NEW.archived_at IS NOT NULL OR NEW.status='archived' THEN RETURN NEW; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'completed' THEN PERFORM public.jerin_enqueue_client_email(NEW.workspace_id,NEW.client_record_id,NEW.id,'kickoff'); END IF;
 ELSIF NEW.status='completed' AND OLD.status IS DISTINCT FROM NEW.status THEN
  PERFORM public.jerin_enqueue_client_email(NEW.workspace_id,NEW.client_record_id,NEW.id,'completion');
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER jerin_client_lifecycle_event AFTER INSERT ON public.clients FOR EACH ROW EXECUTE FUNCTION public.jerin_client_lifecycle_event();
CREATE TRIGGER jerin_project_lifecycle_event AFTER INSERT OR UPDATE OF status ON public.projects FOR EACH ROW EXECUTE FUNCTION public.jerin_project_lifecycle_event();
REVOKE ALL ON FUNCTION public.jerin_client_lifecycle_event(),public.jerin_project_lifecycle_event() FROM PUBLIC,anon,authenticated;

-- Retain the existing SMTP claim implementation. New wrapper coordinates manual
-- sends with queued and already-attempted lifecycle jobs under the same tenant lock.
ALTER FUNCTION public.jerin_claim_client_email(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text) RENAME TO jerin_claim_client_email_base;
CREATE FUNCTION public.jerin_claim_client_email(
 _workspace_id uuid,_actor_id uuid,_client_id uuid,_project_id uuid,_request_id uuid,
 _kind text,_expected_email text,_subject text,_body text,_sender_name text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NOT public.can_manage_workspace(_workspace_id,_actor_id) THEN RETURN jsonb_build_object('state','denied'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_workspace_id::text,0));
 IF NOT EXISTS(SELECT 1 FROM public.client_email_history WHERE workspace_id=_workspace_id AND request_id=_request_id)
  AND EXISTS(SELECT 1 FROM public.client_email_automation_jobs j
   LEFT JOIN public.client_email_automation_rules r ON r.workspace_id=j.workspace_id AND r.kind=j.kind
   WHERE j.workspace_id=_workspace_id AND j.client_id=_client_id AND j.kind=_kind
    AND (_kind='welcome' OR j.project_id IS NOT DISTINCT FROM _project_id)
    AND (j.status IN ('sending','sent','uncertain') OR
     (j.status='queued' AND r.enabled AND r.revision=j.rule_revision AND j.created_at>now()-interval '24 hours')))
 THEN RETURN jsonb_build_object('state','automation_pending'); END IF;
 RETURN public.jerin_claim_client_email_base(_workspace_id,_actor_id,_client_id,_project_id,_request_id,_kind,_expected_email,_subject,_body,_sender_name);
END $$;
REVOKE ALL ON FUNCTION public.jerin_claim_client_email(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jerin_claim_client_email(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text) TO service_role;
-- Worker reads a pending job and prepares a message, but the database authorizes
-- the send and commits the claim before any SMTP attempt. No re-claim after sending.
CREATE FUNCTION public.jerin_claim_automation(_id uuid,_subject text,_body text,_sender_name text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE j public.client_email_automation_jobs%ROWTYPE; r public.client_email_automation_rules%ROWTYPE;
 actor uuid; claim jsonb; failure text;
BEGIN
 SELECT * INTO j FROM public.client_email_automation_jobs WHERE id=_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('state','missing'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(j.workspace_id::text,0));
 SELECT * INTO r FROM public.client_email_automation_rules WHERE workspace_id=j.workspace_id AND kind=j.kind FOR SHARE;
 SELECT * INTO j FROM public.client_email_automation_jobs WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR j.status<>'queued' OR j.available_at>now() THEN RETURN jsonb_build_object('state','busy'); END IF;
 IF r.enabled IS DISTINCT FROM true OR r.revision IS DISTINCT FROM j.rule_revision THEN failure:='rule_disabled';
 ELSIF j.created_at<now()-interval '24 hours' THEN failure:='expired';
 ELSIF NOT EXISTS(SELECT 1 FROM public.clients WHERE id=j.client_id AND workspace_id=j.workspace_id AND lower(btrim(email))=j.recipient_at_event) THEN failure:='recipient_changed';
 END IF;
 IF failure IS NULL AND j.project_id IS NOT NULL THEN
  PERFORM 1 FROM public.projects WHERE id=j.project_id AND workspace_id=j.workspace_id AND client_record_id=j.client_id AND archived_at IS NULL AND status<>'archived'
   AND ((j.kind='completion' AND status='completed') OR (j.kind='kickoff' AND status<>'completed')) FOR SHARE;
  IF NOT FOUND THEN failure:='project_changed'; END IF;
 END IF;
 IF failure IS NULL AND EXISTS(SELECT 1 FROM public.client_email_history h WHERE h.workspace_id=j.workspace_id AND h.client_id=j.client_id AND h.kind=j.kind
  AND (j.kind='welcome' OR h.project_id=j.project_id) AND h.status IN ('sending','sent','uncertain')) THEN failure:='already_contacted'; END IF;
 IF failure IS NULL THEN
  SELECT owner_id INTO actor FROM public.workspaces WHERE id=j.workspace_id;
  claim:=public.jerin_claim_client_email_base(j.workspace_id,actor,j.client_id,j.project_id,j.id,j.kind,j.recipient_at_event,_subject,_body,_sender_name);
  IF claim->>'state'='claimed' THEN
   UPDATE public.client_email_automation_jobs SET status='sending',history_id=(claim->>'id')::uuid,updated_at=now() WHERE id=j.id;
   RETURN claim;
  ELSIF claim->>'state'='limited' THEN
   UPDATE public.client_email_automation_jobs SET available_at=now()+interval '5 minutes',reason='rate_limited',updated_at=now() WHERE id=j.id;
   RETURN claim;
  ELSE failure:=coalesce(claim->>'state','invalid'); END IF;
 END IF;
 UPDATE public.client_email_automation_jobs SET status='skipped',reason=failure,updated_at=now() WHERE id=j.id;
 RETURN jsonb_build_object('state','skipped','reason',failure);
END $$;
CREATE FUNCTION public.jerin_finish_automation(_id uuid,_status text) RETURNS boolean
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE h uuid;
BEGIN
 IF _status NOT IN ('sent','failed','uncertain') THEN RETURN false; END IF;
 SELECT history_id INTO h FROM public.client_email_automation_jobs WHERE id=_id AND status='sending' FOR UPDATE;
 IF NOT FOUND OR h IS NULL THEN RETURN false; END IF;
 IF NOT public.jerin_finish_client_email(h,_status) THEN RETURN false; END IF;
 UPDATE public.client_email_automation_jobs SET status=_status,reason=CASE WHEN _status='uncertain' THEN 'delivery_unconfirmed' WHEN _status='failed' THEN 'preparation_failed' END,updated_at=now() WHERE id=_id;
 RETURN true;
END $$;
CREATE FUNCTION public.jerin_reconcile_automations() RETURNS integer
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE j record; n integer:=0;
BEGIN
 FOR j IN SELECT id FROM public.client_email_automation_jobs WHERE status='sending' AND updated_at<now()-interval '10 minutes' ORDER BY updated_at LIMIT 100 FOR UPDATE SKIP LOCKED LOOP
  IF public.jerin_finish_automation(j.id,'uncertain') THEN n:=n+1; END IF;
 END LOOP;
 UPDATE public.client_email_automation_jobs SET status='skipped',reason='expired',updated_at=now()
 WHERE status='queued' AND created_at<now()-interval '24 hours';
 RETURN n;
END $$;
CREATE FUNCTION public.jerin_defer_automation(_id uuid) RETURNS void
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 UPDATE public.client_email_automation_jobs SET available_at=now()+interval '5 minutes',reason='preparation_retry',updated_at=now()
 WHERE id=_id AND status='queued' AND available_at<=now();
$$;
REVOKE ALL ON FUNCTION public.jerin_claim_automation(uuid,text,text,text),public.jerin_finish_automation(uuid,text),public.jerin_reconcile_automations(),public.jerin_defer_automation(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jerin_claim_automation(uuid,text,text,text),public.jerin_finish_automation(uuid,text),public.jerin_reconcile_automations(),public.jerin_defer_automation(uuid) TO service_role;
