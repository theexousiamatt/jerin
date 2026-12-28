import {Link} from "react-router-dom";
import {useQuery} from "@tanstack/react-query";
import {ArrowRight,Users,Sparkles,Plus,AlertCircle} from "lucide-react";
import {useWorkspace} from "@/hooks/useWorkspace";
import {useClients} from "@/hooks/useClients";
import {supabase} from "@/integrations/supabase/client";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";

export function ClientRelationshipOverview(){
 const {currentWorkspace,role}=useWorkspace();
 const id=currentWorkspace?.id,allowed=role==="owner"||role==="manager";
 const clients=useClients();
 const attention=useQuery({queryKey:["jerin-client-attention",id,role],enabled:!!id&&allowed,queryFn:async()=>{
  const {data,error}=await supabase.rpc("jerin_client_attention",{_workspace_id:id!});if(error)throw error;return data??[];
 }});
 if(!allowed)return null;
 const count=clients.data?.length;
 return <section aria-label="Client relationships" className="space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-base font-semibold tracking-tight">Client relationships</h2><p className="text-xs text-muted-foreground">Stay on top of the people you work with.</p></div><Button asChild variant="ghost" size="sm"><Link to="/clients">All clients<ArrowRight className="ml-1.5 h-4 w-4"/></Link></Button></div>
  <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
   <Card className="space-y-3 rounded-panel p-4">
    <div className="flex items-center justify-between"><span className="text-sm text-muted-foreground">Clients</span><Users className="h-4 w-4 text-muted-foreground"/></div>
    <p className="text-3xl font-semibold tracking-tight tabular-nums">{clients.isLoading||clients.isError?"—":count??0}</p>
    <div className="flex flex-wrap gap-2"><Button asChild size="sm"><Link to="/clients?new=1"><Plus className="mr-1 h-4 w-4"/>New client</Link></Button><Button asChild variant="outline" size="sm"><Link to="/ask-jerin"><Sparkles className="mr-1 h-4 w-4"/>Ask Jerin</Link></Button></div>
   </Card>
   <Card className="overflow-hidden rounded-panel">
    <div className="flex items-center justify-between border-b border-border px-4 py-3"><h3 className="text-sm font-semibold">Clients needing attention</h3><span className="text-xs text-muted-foreground">{attention.isLoading||attention.isError?"—":attention.data?.length===50?"50+":attention.data?.length??0}</span></div>
    {attention.isLoading?<p className="p-4 text-sm text-muted-foreground">Checking client activity…</p>:attention.isError?<div className="p-4"><p className="text-sm text-muted-foreground">Could not load client activity.</p><Button size="sm" variant="ghost" onClick={()=>attention.refetch()}>Try again</Button></div>:!attention.data?.length?<p className="p-4 text-sm text-muted-foreground">No clients currently need attention based on recorded activity.</p>:<div className="divide-y divide-border">{attention.data.slice(0,3).map(item=><Link key={item.client_id} to={"/clients?client="+item.client_id} className="flex items-start gap-3 px-4 py-3 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{item.client_name}</span><span className="block text-xs text-muted-foreground">{[item.overdue_projects?item.overdue_projects+" overdue project(s)":"",item.risk_projects?item.risk_projects+" at risk or blocked":"",!item.overdue_projects&&!item.risk_projects?(item.last_email_at?"No recent accepted email":"No accepted email recorded"):""].filter(Boolean).join(" · ")}</span></span><ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"/></Link>)}</div>}
    {!!attention.data?.length&&<Link to="/ask-jerin" className="block border-t border-border px-4 py-2.5 text-xs font-medium text-primary hover:bg-muted/30">Review all follow-ups</Link>}
   </Card>
  </div>
 </section>;
}
