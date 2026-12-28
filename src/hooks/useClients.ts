import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/hooks/useWorkspace";
import type { Database } from "@/integrations/supabase/types";

export type ClientRecord = Database["public"]["Tables"]["clients"]["Row"];
export type ClientDraft = { name: string; email: string; contact_name: string };

export function useClients() {
  const { currentWorkspace, role } = useWorkspace();
  const workspaceId = currentWorkspace?.id;
  const canManage = role === "owner" || role === "manager";
  return useQuery({
    queryKey: ["client-records", workspaceId, role],
    enabled: !!workspaceId && canManage,
    queryFn: async () => {
      if (!workspaceId) throw new Error("No active workspace.");
      const { data, error } = await supabase.from("clients").select("*")
        .eq("workspace_id", workspaceId).order("name");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useSaveClient() {
  const { currentWorkspace, role } = useWorkspace();
  const workspaceId = currentWorkspace?.id;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, draft }: { id?: string; draft: ClientDraft }) => {
      if (!workspaceId || (role !== "owner" && role !== "manager")) throw new Error("Only workspace managers can manage clients.");
      const name = draft.name.trim();
      const email = draft.email.trim().toLowerCase() || null;
      const contact_name = draft.contact_name.trim() || null;
      if (!name || name.length > 160) throw new Error("Enter a client name (up to 160 characters).");
      if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new Error("Enter a valid email address.");
      const payload = { name, email, contact_name };
      const result = id
        ? await supabase.from("clients").update(payload).eq("id", id).eq("workspace_id", workspaceId).select().single()
        : await supabase.from("clients").insert({ ...payload, workspace_id: workspaceId }).select().single();
      if (result.error) throw result.error;
      return result.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["client-records", workspaceId] }),
  });
}
