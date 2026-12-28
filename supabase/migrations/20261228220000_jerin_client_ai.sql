-- No prompts or responses are persisted. Server-only usage counters bound AI spend.
CREATE TABLE public.jerin_ai_usage (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 feature text NOT NULL CHECK (feature IN ('client_assistant','project_plan')),
 window_hour timestamptz NOT NULL,
 requests integer NOT NULL DEFAULT 1 CHECK(requests>0),
 PRIMARY KEY(workspace_id,actor_id,feature,window_hour)
);
CREATE INDEX jerin_ai_usage_workspace_time_idx ON public.jerin_ai_usage(workspace_id,window_hour);
ALTER TABLE public.jerin_ai_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.jerin_ai_usage FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.jerin_ai_usage TO service_role;
CREATE FUNCTION public.jerin_claim_ai_request(_workspace_id uuid,_actor_id uuid,_feature text)
 RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE bucket timestamptz := date_trunc('hour',now(),'UTC');
BEGIN
 IF _feature='client_assistant' THEN
  IF NOT public.can_manage_workspace(_workspace_id,_actor_id) THEN RETURN false; END IF;
 ELSIF _feature='project_plan' THEN
  IF NOT public.is_workspace_collaborator(_workspace_id,_actor_id) THEN RETURN false; END IF;
 ELSE RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('jerin-ai:'||_workspace_id::text,0));
 DELETE FROM public.jerin_ai_usage WHERE workspace_id=_workspace_id AND window_hour<now()-interval '7 days';
 IF (SELECT coalesce(sum(requests),0) FROM public.jerin_ai_usage WHERE workspace_id=_workspace_id AND window_hour=bucket)>=30
 OR (SELECT coalesce(sum(requests),0) FROM public.jerin_ai_usage WHERE workspace_id=_workspace_id AND actor_id=_actor_id AND window_hour=bucket)>=10
 OR (SELECT coalesce(sum(requests),0) FROM public.jerin_ai_usage WHERE workspace_id=_workspace_id AND window_hour>=date_trunc('day',now(),'UTC'))>=100
 THEN RETURN false;END IF;
 INSERT INTO public.jerin_ai_usage(workspace_id,actor_id,feature,window_hour) VALUES(_workspace_id,_actor_id,_feature,bucket)
 ON CONFLICT(workspace_id,actor_id,feature,window_hour) DO UPDATE SET requests=public.jerin_ai_usage.requests+1;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.jerin_claim_ai_request(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jerin_claim_ai_request(uuid,uuid,text) TO service_role;
-- Deterministic attention signals, not AI guesses about a client's emotions.
-- Only accepted outbound email is counted; no assumptions about opens/replies.
CREATE FUNCTION public.jerin_client_attention(_workspace_id uuid)
 RETURNS TABLE(client_id uuid,client_name text,active_projects bigint,overdue_projects bigint,risk_projects bigint,last_email_at timestamptz,client_created_at timestamptz)
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 WITH project_stats AS (
  SELECT p.client_record_id,
   count(*) FILTER(WHERE p.status NOT IN ('completed','archived')) AS active,
   count(*) FILTER(WHERE p.status NOT IN ('completed','archived') AND p.due_date<current_date) AS overdue,
   count(*) FILTER(WHERE p.status NOT IN ('completed','archived') AND p.health IN ('at_risk','blocked')) AS risk
  FROM public.projects p WHERE p.workspace_id=_workspace_id AND p.archived_at IS NULL AND p.client_record_id IS NOT NULL GROUP BY p.client_record_id
 ), email_stats AS (
  SELECT h.client_id,max(h.created_at) AS latest FROM public.client_email_history h WHERE h.workspace_id=_workspace_id AND h.status='sent' GROUP BY h.client_id
 )
 SELECT c.id,c.name,coalesce(p.active,0),coalesce(p.overdue,0),coalesce(p.risk,0),e.latest,c.created_at
 FROM public.clients c LEFT JOIN project_stats p ON p.client_record_id=c.id LEFT JOIN email_stats e ON e.client_id=c.id
 WHERE c.workspace_id=_workspace_id AND public.can_manage_workspace(_workspace_id,(SELECT auth.uid()))
 AND (coalesce(p.overdue,0)>0 OR coalesce(p.risk,0)>0
  OR (coalesce(p.active,0)>0 AND ((e.latest IS NULL AND c.created_at<now()-interval '7 days') OR e.latest<now()-interval '14 days')))
 ORDER BY coalesce(p.overdue,0) DESC,coalesce(p.risk,0) DESC,e.latest ASC NULLS FIRST,c.id LIMIT 50;
$$;
REVOKE ALL ON FUNCTION public.jerin_client_attention(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.jerin_client_attention(uuid) TO authenticated;
