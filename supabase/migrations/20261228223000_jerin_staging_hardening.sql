-- Restrict direct RPC exposure of trigger routines. Trigger execution is unchanged.
DO $$
DECLARE proc record;
BEGIN
 FOR proc IN SELECT p.oid::regprocedure AS signature FROM pg_proc p
 JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.prorettype IN ('trigger'::regtype,'event_trigger'::regtype)
 LOOP
  EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated',proc.signature);
 END LOOP;
END $$;
CREATE INDEX IF NOT EXISTS clients_created_by_idx ON public.clients(created_by);
CREATE INDEX IF NOT EXISTS jerin_ai_usage_actor_idx ON public.jerin_ai_usage(actor_id);
