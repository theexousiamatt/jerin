import { JerinNavIcon } from "@/components/brand/JerinNavIcon";
import {useState} from "react";
import {Link,useSearchParams} from "react-router-dom";
import {useQuery} from "@tanstack/react-query";
import {Sparkles,ArrowRight,AlertCircle,Loader2} from "lucide-react";
import {PageHeader} from "@/components/PageHeader";
import {EmptyState} from "@/components/states/EmptyState";
import {Card} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {OrdoSelect} from "@/components/ordo/OrdoSelect";
import {OrdoField} from "@/components/ordo/OrdoField";
import {OrdoTextarea} from "@/components/ordo/OrdoTextarea";
import {useWorkspace} from "@/hooks/useWorkspace";
import {useClients,type ClientRecord} from "@/hooks/useClients";
import {supabase} from "@/integrations/supabase/client";
import {requestClientAI} from "@/lib/clientAi";
import type {AiResult} from "../../supabase/functions/_shared/client-ai";

function ClientAssistant({client,workspaceId}:{client:ClientRecord;workspaceId:string}){
 const [question,setQuestion]=useState("");
 const [pending,setPending]=useState(false);
 const [error,setError]=useState("");
 const [result,setResult]=useState<Extract<AiResult,{mode:"summary"|"followup"}>|null>(null);
 async function ask(mode:"summary"|"followup",custom=false){
  if(pending)return;
  setPending(true);setError("");setResult(null);
  try{
   const response=await requestClientAI({workspaceId,clientId:client.id,mode,question:custom?question.trim():undefined});
   if(response.mode==="draft")throw Error("Unexpected response");
   setResult(response);
  }catch(e){setError(e instanceof Error?e.message:"Could not generate advice.");}
  finally{setPending(false);}
 }
 return <div className="space-y-4">
  <div className="flex flex-wrap gap-2">
   <Button variant="outline" disabled={pending} onClick={()=>void ask("summary")}>Summarize relationship</Button>
   <Button variant="outline" disabled={pending} onClick={()=>void ask("followup")}>Suggest follow-up</Button>
  </div>
  <OrdoField label="Ask about this client" htmlFor="jerin-ai-question">
   <OrdoTextarea id="jerin-ai-question" rows={3} maxLength={600} value={question} disabled={pending} onChange={e=>setQuestion(e.target.value)} placeholder="What should I communicate to this client next?"/>
  </OrdoField>
  <Button disabled={pending||!question.trim()} onClick={()=>void ask("summary",true)}>{pending?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<JerinNavIcon name="ask-jerin" size={20} className="mr-2"/>}Ask Jerin</Button>
  {pending&&<p role="status" className="text-sm text-muted-foreground">Reviewing the available client context…</p>}
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  {result&&<div aria-live="polite" className="space-y-4 rounded-card border border-border bg-muted/30 p-4">
   <div><h3 className="mb-2 text-sm font-semibold">{result.mode==="followup"?"Suggested follow-up":"Relationship summary"}</h3><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{result.summary}</p></div>
   {!!result.nextSteps.length&&<div><h4 className="mb-2 text-sm font-semibold">Suggested next steps</h4><ul className="list-disc space-y-2 pl-5 text-sm">{result.nextSteps.map((step,i)=><li key={i} className="break-words">{step}</li>)}</ul></div>}
   <p className="text-xs leading-relaxed text-muted-foreground">{result.limits} Review AI suggestions before acting.</p>
   <Button asChild size="sm" variant="outline"><Link to={"/clients?client="+client.id}>Open client <ArrowRight className="ml-2 h-4 w-4"/></Link></Button>
  </div>}
 </div>;
}
function AskWorkspace({workspaceId}:{workspaceId:string}){
 const {role}=useWorkspace();
 const clients=useClients();
 const [params,setParams]=useSearchParams();const selected=clients.data?.find(c=>c.id===params.get("client"));
 const attention=useQuery({
  queryKey:["jerin-client-attention",workspaceId,role],
  queryFn:async()=>{const {data,error}=await supabase.rpc("jerin_client_attention",{_workspace_id:workspaceId});if(error)throw error;return data??[];},
 });
 function select(id:string){setParams(id==="none"?{}:{client:id},{replace:true});}
 return <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
  <Card className="space-y-5 p-5 sm:p-6">
   <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-small bg-primary/10 text-primary"><JerinNavIcon name="ask-jerin" size={24}/></div><div><h2 className="font-semibold">Client assistant</h2><p className="text-sm text-muted-foreground">Get context and decide what to do next.</p></div></div>
   <p className="rounded-small bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">When you ask Jerin, client and project names, recorded project status and recent email activity metadata are shared with the configured AI provider. Email addresses, message contents, files and comments are not included. Do not enter sensitive details in your question.</p>
   {clients.isLoading?<p className="text-sm text-muted-foreground">Loading clients…</p>:clients.isError?<Button variant="outline" onClick={()=>clients.refetch()}>Retry clients</Button>:!clients.data?.length?<div className="space-y-2"><p className="text-sm text-muted-foreground">Add a client to start using Jerin AI.</p><Button asChild variant="outline"><Link to="/clients">Go to clients</Link></Button></div>:<>
    <OrdoField label="Client" htmlFor="jerin-ai-client"><OrdoSelect id="jerin-ai-client" value={selected?.id??"none"} options={[{value:"none",label:"Select a client"},...clients.data.map(c=>({value:c.id,label:c.name}))]} onValueChange={select}/></OrdoField>
    {selected?<ClientAssistant key={selected.id} workspaceId={workspaceId} client={selected}/>:<p className="text-sm text-muted-foreground">Choose a client to see relationship summaries and follow-up suggestions.</p>}
   </>}
  </Card>
  <Card className="space-y-4 p-5 sm:p-6">
   <div className="flex items-center justify-between gap-2"><div><h2 className="font-semibold">Needs attention</h2><p className="text-sm text-muted-foreground">Based on recorded project and email activity.</p></div><Button variant="ghost" size="sm" disabled={attention.isFetching} onClick={()=>attention.refetch()}>Refresh</Button></div>
   {attention.isLoading?<p className="text-sm text-muted-foreground">Checking client records…</p>:attention.isError?<p role="alert" className="text-sm text-destructive">Attention signals could not be loaded.</p>:!attention.data?.length?<p className="rounded-small bg-muted/30 p-4 text-sm text-muted-foreground">No clients currently match the attention signals.</p>:<div className="divide-y divide-border rounded-small border border-border">
    {attention.data.map(item=><button type="button" key={item.client_id} onClick={()=>select(item.client_id)} className="flex w-full items-start gap-3 p-3.5 text-left hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
     <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"/><span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium">{item.client_name}</span><span className="mt-1 block text-xs text-muted-foreground">{[item.overdue_projects?item.overdue_projects+" overdue project(s)":"",item.risk_projects?item.risk_projects+" at risk or blocked":"",item.last_email_at?"Last accepted email "+new Date(item.last_email_at).toLocaleDateString():"No accepted email recorded"].filter(Boolean).join(" · ")}</span></span><ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground"/>
    </button>)}
   </div>}
   <p className="text-xs leading-relaxed text-muted-foreground">Signals include overdue or at-risk projects, or active clients with no accepted email recorded after 7 days / no recent accepted email for 14 days. These are reminders, not predictions of client satisfaction or proof of delivery.</p>
  </Card>
 </div>;
}
export default function AskJerin(){
 const {currentWorkspace,role}=useWorkspace();
 if(role!=="owner"&&role!=="manager")return <EmptyState icon={Sparkles} title="Client assistant restricted" description="Only workspace owners and managers can access client relationship information."/>;
 return <div><PageHeader title="Ask Jerin" description="A little help staying on top of your client relationships." actions={<Button asChild variant="outline"><Link to="/clients">Clients</Link></Button>}/>{currentWorkspace&&<AskWorkspace key={currentWorkspace.id} workspaceId={currentWorkspace.id}/>}</div>;
}
