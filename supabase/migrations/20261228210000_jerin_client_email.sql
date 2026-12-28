-- Client experience email settings and manual delivery. No triggers send email.
CREATE TABLE public.client_email_brand (
 workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
 sender_name text NOT NULL CHECK (char_length(btrim(sender_name)) BETWEEN 1 AND 100 AND sender_name !~ '[[:cntrl:]]'),
 accent_color text NOT NULL DEFAULT '#262626' CHECK (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
 logo_data text CHECK (logo_data IS NULL OR (char_length(logo_data)<=280000 AND logo_data ~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$'))
);
CREATE TABLE public.client_email_templates (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK (kind IN ('welcome','kickoff','completion','custom')),
 subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 1 AND 200 AND subject !~ '[[:cntrl:]]'),
 body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 10000),
 PRIMARY KEY(workspace_id,kind)
);
CREATE TABLE public.client_email_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 client_id uuid NOT NULL,
 project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
 request_id uuid NOT NULL,
 delivery_id uuid NOT NULL UNIQUE REFERENCES public.smtp_deliveries(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK (kind IN ('welcome','kickoff','completion','custom')),
 recipient text NOT NULL,
 subject text NOT NULL,
 body text NOT NULL,
 sender_name text NOT NULL,
 status text NOT NULL DEFAULT 'sending' CHECK (status IN ('sending','sent','failed','uncertain')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(workspace_id,client_id) REFERENCES public.clients(workspace_id,id) ON DELETE CASCADE,
 UNIQUE(workspace_id,request_id)
);
CREATE INDEX client_email_history_client_idx ON public.client_email_history(workspace_id,client_id,created_at DESC);
CREATE INDEX client_email_history_project_idx ON public.client_email_history(project_id);
ALTER TABLE public.client_email_brand ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_email_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.client_email_brand,public.client_email_templates,public.client_email_history FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.client_email_brand,public.client_email_templates TO authenticated;
GRANT SELECT ON public.client_email_history TO authenticated;
GRANT ALL ON public.client_email_brand,public.client_email_templates,public.client_email_history TO service_role;
CREATE POLICY "Manage email branding" ON public.client_email_brand FOR ALL TO authenticated
 USING(public.can_manage_workspace(workspace_id,(SELECT auth.uid())))
 WITH CHECK(public.can_manage_workspace(workspace_id,(SELECT auth.uid())));
CREATE POLICY "Manage email templates" ON public.client_email_templates FOR ALL TO authenticated
 USING(public.can_manage_workspace(workspace_id,(SELECT auth.uid())))
 WITH CHECK(public.can_manage_workspace(workspace_id,(SELECT auth.uid())));
CREATE POLICY "Managers read client email history" ON public.client_email_history FOR SELECT TO authenticated
 USING(public.can_manage_workspace(workspace_id,(SELECT auth.uid())));
-- One atomic database claim for each explicit Send action. Never retry an
-- existing claim (even if failed) implicitly; an uncertain result needs review.
CREATE FUNCTION public.jerin_claim_client_email(
 _workspace_id uuid,_actor_id uuid,_client_id uuid,_project_id uuid,_request_id uuid,
 _kind text,_expected_email text,_subject text,_body text,_sender_name text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE recipient text; existing public.client_email_history%ROWTYPE; claim jsonb; history_id uuid;
BEGIN
 IF NOT public.can_manage_workspace(_workspace_id,_actor_id) THEN RETURN jsonb_build_object('state','denied'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_workspace_id::text,0));
 SELECT * INTO existing FROM public.client_email_history WHERE workspace_id=_workspace_id AND request_id=_request_id;
 IF FOUND THEN
  IF existing.client_id<>_client_id OR existing.project_id IS DISTINCT FROM _project_id OR existing.kind<>_kind
    OR existing.subject<>_subject OR existing.body<>_body OR existing.recipient<>lower(btrim(_expected_email)) THEN
   RETURN jsonb_build_object('state','conflict');
  END IF;
  RETURN jsonb_build_object('state',existing.status,'id',existing.id);
 END IF;
 IF _kind IS NULL OR _kind NOT IN ('welcome','kickoff','completion','custom') OR _request_id IS NULL
  OR _subject IS NULL OR char_length(btrim(_subject)) NOT BETWEEN 1 AND 200 OR _subject ~ '[[:cntrl:]]'
  OR _body IS NULL OR char_length(btrim(_body)) NOT BETWEEN 1 AND 10000
  OR _sender_name IS NULL OR char_length(btrim(_sender_name)) NOT BETWEEN 1 AND 100 OR _sender_name ~ '[[:cntrl:]]'
 THEN RETURN jsonb_build_object('state','invalid'); END IF;
 IF _kind IN ('kickoff','completion') AND _project_id IS NULL THEN RETURN jsonb_build_object('state','denied'); END IF;
 IF _project_id IS NOT NULL THEN
  PERFORM 1 FROM public.projects WHERE id=_project_id AND workspace_id=_workspace_id AND client_record_id=_client_id FOR SHARE;
  IF NOT FOUND THEN RETURN jsonb_build_object('state','denied'); END IF;
 END IF;
 SELECT lower(btrim(email)) INTO recipient FROM public.clients WHERE id=_client_id AND workspace_id=_workspace_id FOR SHARE;
 IF recipient IS NULL OR recipient IS DISTINCT FROM lower(btrim(_expected_email)) OR char_length(recipient)>254
 OR recipient !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][^[:space:]@,;<>]+$'
 THEN RETURN jsonb_build_object('state','recipient_changed'); END IF;
 IF EXISTS(SELECT 1 FROM public.suppressed_emails WHERE lower(email)=recipient) THEN RETURN jsonb_build_object('state','suppressed'); END IF;
 claim := public.claim_smtp_delivery('client-email:'||_workspace_id::text||':'||_request_id::text,_workspace_id,_actor_id,recipient,'client-'||_kind);
 IF claim->>'state'<>'claimed' THEN RETURN claim; END IF;
 INSERT INTO public.client_email_history(workspace_id,client_id,project_id,request_id,delivery_id,kind,recipient,subject,body,sender_name)
 VALUES(_workspace_id,_client_id,_project_id,_request_id,(claim->>'id')::uuid,_kind,recipient,_subject,_body,_sender_name) RETURNING id INTO history_id;
 RETURN jsonb_build_object('state','claimed','id',history_id,'recipient',recipient);
END $$;
CREATE FUNCTION public.jerin_finish_client_email(_id uuid,_status text) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE delivery uuid;
BEGIN
 IF _status NOT IN ('sent','failed','uncertain') THEN RETURN false; END IF;
 UPDATE public.client_email_history SET status=_status,updated_at=now() WHERE id=_id AND status='sending' RETURNING delivery_id INTO delivery;
 IF delivery IS NULL THEN RETURN false; END IF;
 UPDATE public.smtp_deliveries SET status=_status,updated_at=now() WHERE id=delivery;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.jerin_claim_client_email(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text),public.jerin_finish_client_email(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jerin_claim_client_email(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text),public.jerin_finish_client_email(uuid,text) TO service_role;
