import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspace } from "@/hooks/useWorkspace";
import type {
  ProjectHealth,
  ProjectMemberRole,
  ProjectStatus,
} from "@/lib/projectConstants";

import type { ProjectCoverId } from "@/lib/projectCovers";

export interface ProjectRow {
  cover_image_key?: string | null;
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  client_id: string | null;
  client_record_id?: string | null;
  status: ProjectStatus;
  health: ProjectHealth;
  progress: number;
  start_date: string | null;
  due_date: string | null;
  owner_id: string | null;
  created_by: string | null;
  archived_at: string | null;
  visibility: "workspace" | "restricted";
  created_at: string;
  updated_at: string;
}


export interface ProjectMemberProfile {
  user_id: string;
  role: ProjectMemberRole;
  full_name: string | null;
  avatar_url: string | null;
  email?: string | null;
}

export interface ProjectWithMembers extends ProjectRow {
  members: ProjectMemberProfile[];
}

export interface WorkspaceMemberProfile {
  user_id: string;
  role: string;
  full_name: string | null;
  avatar_url: string | null;
  email: string | null;
}

/** Members of the current workspace (for team & client assignment). */
export function useWorkspaceMembers() {
  const { currentWorkspace } = useWorkspace();
  const workspaceId = currentWorkspace?.id;
  return useQuery({
    queryKey: ["workspace-members", workspaceId],
    enabled: !!workspaceId,
    queryFn: async (): Promise<WorkspaceMemberProfile[]> => {
      const { data: members, error } = await supabase
        .from("workspace_members")
        .select("user_id, role")
        .eq("workspace_id", workspaceId!)
        .eq("status", "active");
      if (error) throw error;
      const ids = (members ?? []).map((m) => m.user_id);
      // Ensure the owner is included even if no explicit membership row exists.
      if (currentWorkspace?.owner_id && !ids.includes(currentWorkspace.owner_id)) {
        ids.push(currentWorkspace.owner_id);
      }
      if (ids.length === 0) return [];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_url, email")
        .in("id", ids);
      const profileMap = new Map(profiles.map((p) => [p.id, p]));
      return ids.map((id) => {
        const m = (members ?? []).find((x) => x.user_id === id);
        const p = profileMap.get(id);
        return {
          user_id: id,
          role: id === currentWorkspace?.owner_id ? "owner" : m?.role ?? "member",
          full_name: p?.full_name ?? null,
          avatar_url: p?.avatar_url ?? null,
          email: p?.email ?? null,
        };
      });
    },
  });
}

/** All projects in the current workspace, with member profiles attached. */
export function useProjects(options?: { includeArchived?: boolean }) {
  const { currentWorkspace } = useWorkspace();
  const workspaceId = currentWorkspace?.id;
  const includeArchived = options?.includeArchived ?? false;
  return useQuery({
    queryKey: ["projects", workspaceId, includeArchived],
    enabled: !!workspaceId,
    queryFn: async (): Promise<ProjectWithMembers[]> => {
      const list: ProjectRow[] = [];
      const pageSize = 500;
      for (let from = 0; ; from += pageSize) {
        let query = supabase.from("projects").select("*").eq("workspace_id", workspaceId!);
        if (!includeArchived) query = query.is("archived_at", null);
        const { data, error } = await query.order("updated_at", { ascending: false }).order("id").range(from, from + pageSize - 1);
        if (error) throw error;
        list.push(...(data ?? []) as ProjectRow[]);
        if ((data?.length ?? 0) < pageSize) break;
      }
      if (list.length === 0) return [];


      const ids = list.map((p) => p.id);
      const batches = <T,>(values: T[]) => Array.from({ length: Math.ceil(values.length / 100) },
        (_, index) => values.slice(index * 100, (index + 1) * 100));
      const members = (await Promise.all(batches(ids).map(async ids => {
        const { data } = await supabase.from("project_members").select("project_id, user_id, role").in("project_id", ids);
        return data ?? [];
      }))).flat();
      const memberIds = Array.from(new Set(members.map((member) => member.user_id)));
      const profiles = (await Promise.all(batches(memberIds).map(async ids => {
        const { data } = await supabase.from("profiles").select("id, full_name, avatar_url").in("id", ids);
        return data ?? [];
      }))).flat();
      const profileMap = new Map(profiles.map((p) => [p.id, p]));

      return list.map((p) => ({
        ...p,
        members: members
          .filter((m) => m.project_id === p.id)
          .map((m) => ({
            user_id: m.user_id,
            role: m.role as ProjectMemberRole,
            full_name: profileMap.get(m.user_id)?.full_name ?? null,
            avatar_url: profileMap.get(m.user_id)?.avatar_url ?? null,
          })),
      }));
    },
  });
}

export interface AiPlanItem {
  type: "milestone" | "task";
  title: string;
  description?: string;
  priority?: string;
  due_offset_days?: number;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  client_id?: string | null;
  client_record_id?: string | null;
  start_date?: string | null;
  due_date?: string | null;
  member_ids: string[];
  client_user_ids: string[];
  owner_id?: string | null;
  plan_items?: AiPlanItem[];
}

export function useCreateProject() {
  const { user } = useAuth();
  const { currentWorkspace } = useWorkspace();
  const qc = useQueryClient();
  const workspaceId = currentWorkspace?.id;

  return useMutation({
    mutationFn: async (input: CreateProjectInput): Promise<ProjectRow> => {
      if (!workspaceId || !user) throw new Error("No active workspace.");

      const { data, error } = await supabase.rpc("jerin_create_project", {
        _workspace_id: workspaceId,
        _name: input.name,
        _description: input.description ?? null,
        _client_id: input.client_id ?? null,
        _client_record_id: input.client_record_id ?? null,
        _start_date: input.start_date ?? null,
        _due_date: input.due_date ?? null,
        _owner_id: input.owner_id ?? user.id,
        _member_ids: input.member_ids,
        _client_user_ids: input.client_user_ids,
        _plan_items: (input.plan_items ?? []).map(item => ({
          type: item.type,
          title: item.title,
          description: item.description ?? null,
          priority: item.priority ?? null,
          due_offset_days: item.due_offset_days ?? null,
        })),
      }).single();
      if (error) throw error;
      if (!data) throw new Error("Project creation could not be confirmed.");
      return data as ProjectRow;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects", workspaceId] });
    },
  });
}

export interface UpdateProjectInput {
  cover_image_key?: ProjectCoverId | null;
  id: string;
  name?: string;
  description?: string | null;
  due_date?: string | null;
  client_id?: string | null;
  client_record_id?: string | null;
  status?: ProjectStatus;
  owner_id?: string | null;
}

/** Edit core project settings (rename, description, due date, client, status, owner). */
export function useUpdateProject() {
  const { currentWorkspace } = useWorkspace();
  const qc = useQueryClient();
  const workspaceId = currentWorkspace?.id;
  return useMutation({
    mutationFn: async ({ id, ...patch }: UpdateProjectInput) => {
      const { data, error } = await supabase.from("projects").update(patch).eq("id", id).eq("workspace_id", workspaceId!).select("id").maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error("This project could not be updated.");
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["projects", workspaceId] });
      qc.invalidateQueries({ queryKey: ["project", vars.id] });
      qc.invalidateQueries({ queryKey: ["studio-dashboard", workspaceId] });
    },
  });
}

/** Soft-delete: archive (hide from active views) or restore a project. */
export function useArchiveProject() {
  const { currentWorkspace } = useWorkspace();
  const qc = useQueryClient();
  const workspaceId = currentWorkspace?.id;
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const { error } = await supabase
        .from("projects")
        .update(
          archived
            ? { archived_at: new Date().toISOString(), status: "archived" }
            : { archived_at: null, status: "active" },
        )
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["projects", workspaceId] });
      qc.invalidateQueries({ queryKey: ["project", vars.id] });
    },
  });
}

export interface DeletionReport {
  project_id: string;
  deleted: boolean;
  records: Record<string, number>;
}

/** Owner-only hard delete. Cascades child records and returns a report. */
export function useDeleteProject() {
  const { currentWorkspace } = useWorkspace();
  const qc = useQueryClient();
  const workspaceId = currentWorkspace?.id;
  return useMutation({
    mutationFn: async (id: string): Promise<DeletionReport> => {
      const { data, error } = await supabase.rpc("delete_project", { _project_id: id });
      if (error) throw error;
      return data as unknown as DeletionReport;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects", workspaceId] });
    },
  });
}

export interface DuplicateProjectInput {
  projectId: string;
  name: string;
  copySettings: boolean;
  copyClient: boolean;
  copyTeam: boolean;
  copyMilestones: boolean;
  copyTasks: boolean;
  copyDueDates: boolean;
  copyComments: boolean;
  copyDeliverables: boolean;
  copyFiles: boolean;
}

export interface DuplicateProjectResult {
  projectId: string;
  name: string;
  records: Record<string, number>;
}

/** Duplicate a project via the dedicated duplication service (owner/manager only). */
export function useDuplicateProject() {
  const { currentWorkspace } = useWorkspace();
  const qc = useQueryClient();
  const workspaceId = currentWorkspace?.id;
  return useMutation({
    mutationFn: async (input: DuplicateProjectInput): Promise<DuplicateProjectResult> => {
      const { data, error } = await supabase.functions.invoke("duplicate-project", {
        body: input,
      });
      if (error) {
        // Surface the function's structured error message when present.
        const msg = (data as { error?: string })?.error ?? error.message;
        throw new Error(typeof msg === "string" ? msg : "Failed to duplicate project.");
      }
      if ((data as { error?: string })?.error) {
        throw new Error((data as { error: string }).error);
      }
      return data as DuplicateProjectResult;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects", workspaceId] });
    },
  });
}


