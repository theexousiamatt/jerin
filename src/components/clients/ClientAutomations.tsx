import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useWorkspace } from "@/hooks/useWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { emailLabels } from "../../../supabase/functions/_shared/client-email";

const automationKinds = ["welcome","kickoff","completion"] as const;
type AutomationKind = typeof automationKinds[number];
const descriptions: Record<AutomationKind,string> = {
 welcome:"When a new client is added.",
 kickoff:"When a new project is created with a client.",
 completion:"When a client's project is marked complete.",
};
const reasons: Record<string,string> = {
 missing_email:"No client email address",
 rule_disabled:"Automation turned off",
 recipient_changed:"Client email changed",
 project_changed:"Project changed or was removed",
 already_contacted:"Lifecycle email already sent or in progress",
 suppressed:"Recipient opted out",
 rate_limited:"Waiting for the sending limit",
 preparation_retry:"Preparing to retry",
 expired:"Event expired",
 delivery_unconfirmed:"Delivery needs review",
 preparation_failed:"Could not prepare email",
 invalid:"Invalid personalized template",
 denied:"Client or project unavailable",
};
const states: Record<string,string> = {
 queued:"Scheduled",sending:"Sending / needs review",sent:"Accepted by email server",
 skipped:"Skipped",failed:"Failed",uncertain:"Delivery uncertain",
};
export function useAutomationJobs(clientId?:string) {
 const {currentWorkspace,role}=useWorkspace();
 const id=currentWorkspace?.id;
 return useQuery({
  queryKey:["client-email-automation-jobs",id,clientId??"all",role],
  enabled:!!id&&(role==="owner"||role==="manager"),
  refetchInterval:30000,
  queryFn:async()=>{
   let request=supabase.from("client_email_automation_jobs").select("id,kind,status,reason,project_id,client_id,created_at,recipient_at_event").eq("workspace_id",id!);
   if(clientId)request=request.eq("client_id",clientId);
   const {data,error}=await request.order("created_at",{ascending:false}).limit(clientId?30:10);
   if(error)throw error;
   return data??[];
  }
 });
}
export function AutomationActivity({clientId}:{clientId?:string}) {
 const jobs=useAutomationJobs(clientId);
 if(jobs.isLoading)return <p className="text-xs text-muted-foreground">Loading automation activity…</p>;
 if(jobs.isError)return <Button size="sm" variant="outline" onClick={()=>jobs.refetch()}>Retry automation activity</Button>;
 if(!jobs.data?.length)return clientId?null:<p className="text-xs text-muted-foreground">No automated emails yet.</p>;
 return <div className="space-y-2">
  <h4 className="text-xs font-medium text-muted-foreground">{clientId?"Automated activity":"Recent automated activity"}</h4>
  <div className="divide-y divide-border rounded-small border border-border">
   {jobs.data.map(job=><div key={job.id} className="space-y-1 p-3">
    <div className="flex flex-wrap items-center justify-between gap-1"><p className="text-sm font-medium">{emailLabels[job.kind as AutomationKind]??"Client email"}</p><span className="text-xs text-muted-foreground">{states[job.status]??job.status}</span></div>
    {!clientId&&job.recipient_at_event&&<p className="break-all text-xs text-muted-foreground">{job.recipient_at_event}</p>}
    <p className="text-xs text-muted-foreground">{job.reason?reasons[job.reason]??"Review automation activity":new Date(job.created_at).toLocaleString()}</p>
   </div>)}
  </div>
 </div>;
}
export function ClientAutomationSettings() {
 const {currentWorkspace,role}=useWorkspace();const qc=useQueryClient();const id=currentWorkspace?.id;
 const key=["client-email-automation-rules",id,role];
 const rules=useQuery({queryKey:key,enabled:!!id&&(role==="owner"||role==="manager"),queryFn:async()=>{
  const {data,error}=await supabase.from("client_email_automation_rules").select("kind,enabled").eq("workspace_id",id!);
  if(error)throw error;return data??[];
 }});
 const update=useMutation({
  mutationFn:async({kind,enabled}:{kind:AutomationKind;enabled:boolean})=>{
   if(!id||(role!=="owner"&&role!=="manager"))throw new Error("Only workspace managers can set automations.");
   const {error}=await supabase.from("client_email_automation_rules").upsert({workspace_id:id,kind,enabled},{onConflict:"workspace_id,kind"});
   if(error)throw error;
  },
  onSuccess:async(_data,params)=>{
   await qc.invalidateQueries({queryKey:key});
   await qc.invalidateQueries({queryKey:["client-email-automation-jobs",id]});
   toast.success(params.enabled?"Automation enabled":"Automation disabled");
  },
  onError:()=>toast.error("Could not save automation. Please try again."),
 });
 return <section className="space-y-4 border-b border-border pb-6">
  <div><h3 className="text-sm font-semibold">Email automations</h3><p className="mt-1 text-xs text-muted-foreground">Automatically send your saved templates for new client and project events. All rules are off until enabled.</p></div>
  {rules.isLoading?<p className="text-sm text-muted-foreground">Loading automations…</p>:rules.isError?<Button variant="outline" size="sm" onClick={()=>rules.refetch()}>Retry automations</Button>:
   <div className="divide-y divide-border rounded-small border border-border">{automationKinds.map(kind=>{
    const enabled=rules.data?.find(rule=>rule.kind===kind)?.enabled??false;
    return <div key={kind} className="flex items-center justify-between gap-3 p-3.5">
     <div className="min-w-0"><label htmlFor={"automation-"+kind} className="text-sm font-medium">{emailLabels[kind]}</label><p className="mt-0.5 text-xs text-muted-foreground">{descriptions[kind]}</p></div>
     <Switch id={"automation-"+kind} aria-label={emailLabels[kind]} checked={enabled} disabled={update.isPending} onCheckedChange={checked=>update.mutate({kind,enabled:checked})}/>
    </div>;
   })}</div>}
  <p className="text-xs text-muted-foreground">Turning a rule off cancels queued emails, but cannot recall an email already being sent. Existing clients and past events are not contacted retroactively.</p>
  <AutomationActivity/>
 </section>;
}
