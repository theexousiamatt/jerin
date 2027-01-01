import { useState } from "react";
import { CheckCircle2, Circle, Flag, Plus } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OrdoField } from "@/components/ordo/OrdoField";
import { OrdoTextarea } from "@/components/ordo/OrdoTextarea";
import { EmptyState } from "@/components/states/EmptyState";
import { useProjectMilestones } from "@/hooks/useProjectData";
import { supabase } from "@/integrations/supabase/client";
import { dateShort } from "@/lib/format";
import { cn } from "@/lib/utils";

export function MilestonesTab({ projectId, workspaceId, canManage = false }: {
  projectId: string; workspaceId: string; canManage?: boolean;
}) {
  const { data: milestones = [], isLoading, isError, refetch } = useProjectMilestones(projectId);
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["project-milestones", projectId] });
    await qc.invalidateQueries({ queryKey: ["project-activity", projectId] });
  };
  async function create() {
    if (!canManage || busy || !title.trim() || title.trim().length > 200) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("milestones").insert({
        project_id: projectId, workspace_id: workspaceId, title: title.trim(),
        description: description.trim() || null, due_date: dueDate || null, status: "pending",
      });
      if (error) throw error;
      await refresh();
      setTitle(""); setDescription(""); setDueDate(""); setAdding(false);
      toast.success("Milestone added.");
    } catch { toast.error("Could not add milestone."); }
    finally { setBusy(false); }
  }
  async function toggle(id: string, done: boolean) {
    if (!canManage || busy) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.from("milestones").update({
        status: done ? "pending" : "completed",
        completed: !done, completed_at: done ? null : new Date().toISOString(),
      }).eq("id", id).eq("project_id", projectId).eq("workspace_id", workspaceId).select("id").single();
      if (error || !data) throw error ?? new Error("Milestone unavailable");
      await refresh();
      toast.success(done ? "Milestone reopened." : "Milestone completed.");
    } catch { toast.error("Could not update milestone."); }
    finally { setBusy(false); }
  }
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading milestones…</p>;
  if (isError) return <Button variant="outline" onClick={() => void refetch()}>Retry loading milestones</Button>;
  return (
    <div className="space-y-3">
      {canManage && milestones.length > 0 && !adding && <div className="flex justify-end">
        <Button variant="outline" onClick={() => setAdding(true)}><Plus className="mr-2 h-4 w-4"/>Add milestone</Button>
      </div>}
      {canManage && adding && <Card className="space-y-4 p-4">
        <OrdoField label="Milestone title" htmlFor="milestone-title" required><Input id="milestone-title" value={title} maxLength={200} onChange={e=>setTitle(e.target.value)} /></OrdoField>
        <OrdoField label="Description (optional)" htmlFor="milestone-description"><OrdoTextarea id="milestone-description" value={description} maxLength={5000} onChange={e=>setDescription(e.target.value)} /></OrdoField>
        <OrdoField label="Due date (optional)" htmlFor="milestone-due-date"><Input id="milestone-due-date" type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)} /></OrdoField>
        <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={busy} onClick={()=>setAdding(false)}>Cancel</Button><Button disabled={busy||!title.trim()} onClick={()=>void create()}>Add milestone</Button></div>
      </Card>}
      {milestones.length === 0 && !adding && <EmptyState icon={Flag} title="No milestones" description="Milestones mark key checkpoints in your project timeline." actionLabel={canManage?"Add milestone":undefined} onAction={canManage?()=>setAdding(true):undefined}/>}
      {milestones.map((m) => {
        const done = m.status === "completed";
        const icon = done
          ? <CheckCircle2 className="h-5 w-5 text-emerald-500" />
          : <Circle className="h-5 w-5 text-muted-foreground" />;
        return (
          <Card key={m.id} className="flex items-start gap-3 p-4">
            {canManage ? <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" disabled={busy} aria-label={done?`Reopen milestone: ${m.title}`:`Complete milestone: ${m.title}`} onClick={()=>void toggle(m.id,done)}>{icon}</Button> : <span className="mt-0.5">{icon}</span>}
            <div className="min-w-0 flex-1">
              <p className={cn("font-medium", done && "text-muted-foreground line-through")}>{m.title}</p>
              {m.description && <p className="mt-0.5 text-sm text-muted-foreground">{m.description}</p>}
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">{dateShort(m.due_date)}</span>
          </Card>
        );
      })}
    </div>
  );
}
