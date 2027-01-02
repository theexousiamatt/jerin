import { JerinNavIcon } from "@/components/brand/JerinNavIcon";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Users, Plus, AlertCircle, CheckCircle2 } from "lucide-react";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useClients } from "@/hooks/useClients";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { DashboardPanel, DashboardLink, DashboardEmpty } from "@/components/dashboard/DashboardPanel";

export function ClientRelationshipOverview() {
  const { currentWorkspace, role } = useWorkspace();
  const id = currentWorkspace?.id, allowed = role === "owner" || role === "manager";
  const clients = useClients();
  const attention = useQuery({
    queryKey: ["jerin-client-attention", id, role],
    enabled: !!id && allowed,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("jerin_client_attention", { _workspace_id: id! });
      if (error) throw error;
      return data ?? [];
    },
  });
  if (!allowed) return null;

  const count = clients.data?.length;
  const attentionCount = attention.isLoading || attention.isError ? "—" : attention.data?.length === 50 ? "50+" : attention.data?.length ?? 0;

  return <DashboardPanel id="client-relationships" title="Client relationships" subtitle="Stay on top of the people you work with." action={<DashboardLink to="/clients">All clients</DashboardLink>}>
    <div className="grid divide-y divide-border md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:divide-x md:divide-y-0">
      <div className="flex flex-col items-start gap-3 px-4 py-4 sm:px-5">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><Users className="h-4 w-4" strokeWidth={1.7} aria-hidden="true"/>Clients</div>
        <p className="text-[30px] font-semibold leading-none tracking-tight tabular-nums">{clients.isLoading || clients.isError ? "—" : count ?? 0}</p>
        {clients.isError && <p className="text-xs text-muted-foreground">Could not load clients.</p>}
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" className="rounded-lg shadow-none"><Link to="/clients?new=1"><Plus className="mr-1.5 h-4 w-4"/>New client</Link></Button>
          <Button asChild variant="outline" size="sm" className="rounded-lg bg-card shadow-none"><Link to="/ask-jerin"><JerinNavIcon name="ask-jerin" size={20} className="mr-1.5"/>Ask Jerin</Link></Button>
        </div>
      </div>
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-5">
          <h3 className="text-sm font-medium">Clients needing attention</h3><span className="text-xs font-medium tabular-nums text-muted-foreground">{attentionCount}</span>
        </div>
        {attention.isLoading ? <p className="px-4 py-4 text-xs text-muted-foreground sm:px-5">Checking client activity…</p> : attention.isError ? <div className="px-4 py-4 sm:px-5"><p className="text-sm text-muted-foreground">Could not load client activity.</p><Button size="sm" variant="ghost" onClick={() => attention.refetch()}>Try again</Button></div>
        : !attention.data?.length ? <DashboardEmpty icon={CheckCircle2} title="No clients currently need attention" detail="Based on recorded activity."/>
        : <div className="divide-y divide-border">{attention.data.slice(0,3).map(item=><Link key={item.client_id} to={"/clients?client="+item.client_id} className="flex items-start gap-3 px-4 py-3 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true"/>
          <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium">{item.client_name}</span>
            <span className="mt-0.5 block break-words text-xs leading-relaxed text-muted-foreground">{[item.overdue_projects?item.overdue_projects+" overdue project(s)":"",item.risk_projects?item.risk_projects+" at risk or blocked":"",!item.overdue_projects&&!item.risk_projects?(item.last_email_at?"No recent accepted email":"No accepted email recorded"):""].filter(Boolean).join(" · ")}</span>
          </span><ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true"/>
        </Link>)}</div>}
        {!!attention.data?.length && <div className="border-t border-border px-4 py-2 sm:px-5"><DashboardLink to="/ask-jerin">Review all follow-ups</DashboardLink></div>}
      </div>
    </div>
  </DashboardPanel>;
}
