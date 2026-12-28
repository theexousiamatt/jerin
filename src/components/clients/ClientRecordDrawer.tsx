import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ClientEmailPanel } from "@/components/clients/ClientEmail";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { OrdoDrawer } from "@/components/ordo/OrdoDrawer";
import { OrdoField } from "@/components/ordo/OrdoField";
import { OrdoInput } from "@/components/ordo/OrdoInput";
import { Button } from "@/components/ui/button";
import { useSaveClient, type ClientRecord, type ClientDraft } from "@/hooks/useClients";
import type { ProjectRow } from "@/hooks/useProjects";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client?: ClientRecord | null;
  projects: ProjectRow[];
  initialProjectId?: string | null;
};

const emptyDraft: ClientDraft = { name: "", email: "", contact_name: "" };

export function ClientRecordDrawer({ open, onOpenChange, client, projects, initialProjectId }: Props) {
  const [draft, setDraft] = useState<ClientDraft>(emptyDraft);
  const save = useSaveClient();
  useEffect(() => {
    if (open) setDraft(client ? { name: client.name, email: client.email ?? "", contact_name: client.contact_name ?? "" } : emptyDraft);
  }, [open, client]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending || !draft.name.trim()) return;
    try {
      await save.mutateAsync({ id: client?.id, draft });
      toast.success(client ? "Client updated" : "Client added");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save client. Please try again.");
    }
  }

  return (
    <OrdoDrawer open={open} onOpenChange={next => { if (!save.isPending) onOpenChange(next); }}
      title={client ? client.name : "New client"}
      description={client ? "Manage client information and related projects." : "Add a client without inviting them to Jerin."}
      footer={<>
        <Button variant="outline" type="button" disabled={save.isPending} onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button type="submit" form="jerin-client-form" disabled={save.isPending || !draft.name.trim()}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {client ? "Save changes" : "Add client"}
        </Button>
      </>}>
      <form id="jerin-client-form" onSubmit={submit} className="space-y-5">
        <OrdoField label="Client or business name" htmlFor="crm-name">
          <OrdoInput id="crm-name" required maxLength={160} placeholder="e.g. Inspirare Studio" value={draft.name}
            onChange={event => setDraft(prev => ({ ...prev, name: event.target.value }))} />
        </OrdoField>
        <OrdoField label="Email address (optional)" htmlFor="crm-email">
          <OrdoInput id="crm-email" type="email" maxLength={254} placeholder="hello@business.com" value={draft.email}
            onChange={event => setDraft(prev => ({ ...prev, email: event.target.value }))} />
        </OrdoField>
        <OrdoField label="Contact person (optional)" htmlFor="crm-contact">
          <OrdoInput id="crm-contact" maxLength={160} placeholder="Full name" value={draft.contact_name}
            onChange={event => setDraft(prev => ({ ...prev, contact_name: event.target.value }))} />
        </OrdoField>
      </form>
      {client && <section className="mt-8 space-y-3 border-t border-border pt-5">
        <Button asChild variant="outline" className="w-full"><Link to={"/ask-jerin?client="+client.id} onClick={()=>onOpenChange(false)}><Sparkles className="mr-2 h-4 w-4"/>Ask Jerin about this client</Link></Button>
        <h3 className="text-sm font-semibold">Projects ({projects.length})</h3>
        {projects.length === 0 ? <p className="text-sm text-muted-foreground">No projects linked to this client yet.</p> :
          <div className="divide-y divide-border rounded-small border border-border">
            {projects.map(project => <Link key={project.id} to={"/projects/" + project.id}
              onClick={() => onOpenChange(false)} className="block p-3 text-sm font-medium hover:bg-muted/40">
              {project.name}<span className="ml-2 text-xs font-normal capitalize text-muted-foreground">{project.status.replace(/_/g, " ")}</span>
            </Link>)}
          </div>}
      </section>}
      {client && open && <ClientEmailPanel client={client} projects={projects} initialProjectId={initialProjectId} />}
    </OrdoDrawer>
  );
}
