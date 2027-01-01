-- Optional business reply routing and tenant-consistent milestones.
ALTER TABLE public.client_email_brand ADD COLUMN reply_to text
 CHECK (reply_to IS NULL OR (char_length(reply_to) <= 254 AND btrim(reply_to)=reply_to AND reply_to ~ '^[^[:space:][:cntrl:]@<>,";]+@[^[:space:][:cntrl:]@<>,";]+[.][^[:space:][:cntrl:]@<>,";]+$'));
ALTER POLICY "Manage milestones" ON public.milestones
 USING (public.can_contribute_project(project_id,auth.uid()))
 WITH CHECK (public.can_contribute_project(project_id,auth.uid()) AND EXISTS (
  SELECT 1 FROM public.projects p WHERE p.id=milestones.project_id AND p.workspace_id=milestones.workspace_id
 ));
