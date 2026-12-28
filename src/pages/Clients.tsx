import { useInvitationProjects } from "@/hooks/useInvitationProjects";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ClientEmailSettings } from "@/components/clients/ClientEmail";
import { useClients, type ClientRecord } from "@/hooks/useClients";
import { useProjects } from "@/hooks/useProjects";
import { ClientRecordDrawer } from "@/components/clients/ClientRecordDrawer";
import { Input } from "@/components/ui/input";
import { Users, Plus, Mail, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/states/EmptyState";
import { LoadingList } from "@/components/states/LoadingState";
import { InviteMemberDrawer } from "@/components/team/InviteMemberDrawer";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useTeam } from "@/hooks/useTeam";
import { roleBadge } from "@/lib/roles";
import { timeAgo } from "@/lib/format";

function initials(name: string | null, email: string | null) {
  const base = name ?? email ?? "?";
  return base
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export default function Clients() {
  const { currentWorkspace, role } = useWorkspace();
  const { members, invitations, loading, busy, inviteMembers } = useTeam();
  const [inviteOpen, setInviteOpen] = useState(false);
  const invitationProjects = useInvitationProjects(inviteOpen);
  const records = useClients();
  const projects = useProjects();
  const [recordOpen, setRecordOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<ClientRecord | null>(null);
  const [search, setSearch] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const targetClient = params.get("client");
  const targetProject = params.get("project");
  const newClient = params.get("new")==="1";
  useEffect(() => { setRecordOpen(false); setSelectedClient(null); setSearch(""); setSettingsOpen(false); }, [currentWorkspace?.id]);
  useEffect(() => { if (!targetClient) return; const match = records.data?.find(c => c.id === targetClient); if (match) { setSelectedClient(match); setRecordOpen(true); } }, [targetClient, records.data]);

  useEffect(()=>{if(newClient){setSelectedClient(null);setRecordOpen(true);}},[newClient,currentWorkspace?.id]);
  const canInvite = role === "owner" || role === "manager";

  const clients = useMemo(
    () => members.filter((m) => m.role === "client"),
    [members],
  );
  const pendingClients = useMemo(
    () => invitations.filter((i) => i.role === "client"),
    [invitations],
  );

  const visibleRecords = (records.data ?? []).filter(c => [c.name, c.email, c.contact_name].some(v => v?.toLowerCase().includes(search.trim().toLowerCase())));
  const openNewClient = () => { setParams({new:"1"},{replace:true});setSelectedClient(null); setRecordOpen(true); };
  const relatedProjects = (projects.data ?? []).filter(p => p.client_record_id === selectedClient?.id);

  if (!canInvite) return <EmptyState icon={Users} title="Client access restricted" description="Only workspace owners and managers can manage client records." />;

  return (
    <div>
      <PageHeader
        title="Clients"
        description="Manage the people and businesses you work with."
        actions={
          canInvite ? (
            <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/ask-jerin"><Sparkles className="mr-1.5 h-4 w-4"/>Ask Jerin</Link></Button><Button variant="outline" onClick={() => setSettingsOpen(true)}><Mail className="mr-1.5 h-4 w-4" />Email settings</Button><Button onClick={openNewClient}>
              <Plus className="mr-1.5 h-4 w-4" /> New client
            </Button></div>
          ) : undefined
        }
      />

      <section className="mb-8 space-y-4">
        <Input aria-label="Search clients" placeholder="Search clients…" value={search} onChange={e => setSearch(e.target.value)} className="max-w-md" />
        {records.isLoading ? <LoadingList rows={3} /> : records.isError ? <div className="rounded-small border border-border p-4 text-sm"><p>Client records could not be loaded.</p><Button className="mt-2" size="sm" variant="outline" onClick={() => records.refetch()}>Try again</Button></div> : visibleRecords.length ? (
          <Card className="divide-y divide-border">
            {visibleRecords.map(client => <button key={client.id} type="button" onClick={() => { setSelectedClient(client); setRecordOpen(true); }} className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Avatar className="h-10 w-10"><AvatarFallback>{initials(client.name, client.email)}</AvatarFallback></Avatar>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{client.name}</span><span className="block truncate text-xs text-muted-foreground">{client.email ?? client.contact_name ?? "No contact details"}</span></span>
              <span className="shrink-0 text-xs text-muted-foreground">{projects.isLoading || projects.isError ? "—" : (projects.data ?? []).filter(p => p.client_record_id === client.id).length + " projects"}</span>
            </button>)}
          </Card>
        ) : search.trim() ? <p className="py-6 text-center text-sm text-muted-foreground">No matching clients.</p> : <EmptyState icon={Users} title="Add your first client" description="Keep track of clients and their projects, even if they never sign in to Jerin." actionLabel="New client" onAction={openNewClient} />}
      </section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-5"><h2 className="text-sm font-semibold">Client portal access</h2><Button variant="outline" size="sm" onClick={() => setInviteOpen(true)}>Invite to portal</Button></div>
      {loading ? (
        <LoadingList rows={4} />
      ) : clients.length === 0 && pendingClients.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No portal invitations"
          description="Inviting a client is optional. Portal access is separate from the client record."
        />
      ) : (
        <div className="space-y-6">
          {clients.length > 0 && (
            <Card className="divide-y divide-border">
              {clients.map((c) => (
                <div key={c.id} className="flex items-center gap-3 p-4">
                  <Avatar className="h-9 w-9">
                    <AvatarFallback>{initials(c.full_name, c.email)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {c.full_name ?? c.email ?? "Client"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{c.email}</p>
                  </div>
                  <Badge className={roleBadge("client")}>Client</Badge>
                </div>
              ))}
            </Card>
          )}

          {pendingClients.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-semibold text-muted-foreground">
                Pending invitations
              </h2>
              <Card className="divide-y divide-border">
                {pendingClients.map((i) => (
                  <div key={i.id} className="flex items-center gap-3 p-4">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{i.email}</p>
                      <p className="text-xs text-muted-foreground">
                        {i.project_name ? `Project: ${i.project_name}` : "Client workspace"} · Invited {timeAgo(i.created_at)}
                      </p>
                    </div>
                    <Badge variant="secondary">Pending</Badge>
                  </div>
                ))}
              </Card>
            </section>
          )}
        </div>
      )}

      <ClientRecordDrawer key={`${currentWorkspace?.id}:${selectedClient?.id ?? "new"}:${targetProject ?? ""}`} open={recordOpen} onOpenChange={open => { setRecordOpen(open); if (!open && (targetClient||newClient)) setParams({}, {replace:true}); }} client={selectedClient} projects={relatedProjects} onSaved={record=>{setSelectedClient(record);setRecordOpen(true);setParams({client:record.id},{replace:true});}} initialProjectId={targetClient === selectedClient?.id ? targetProject : null} />
      <ClientEmailSettings key={currentWorkspace?.id} open={settingsOpen} onOpenChange={setSettingsOpen} />
      <InviteMemberDrawer
        projects={invitationProjects.data} projectsLoading={invitationProjects.isLoading} projectsError={invitationProjects.isError}
        initialRole="client"
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        workspaceName={currentWorkspace?.name ?? "your workspace"}
        busy={busy}
        onInvite={inviteMembers}
      />
    </div>
  );
}

