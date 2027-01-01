import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Mail, ImagePlus, Sparkles, Loader2 } from "lucide-react";
import { Tabs,TabsList,TabsTrigger,TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OrdoDrawer } from "@/components/ordo/OrdoDrawer";
import { ClientAutomationSettings, AutomationActivity, useAutomationJobs } from "@/components/clients/ClientAutomations";
import { OrdoSelect } from "@/components/ordo/OrdoSelect";
import { OrdoField } from "@/components/ordo/OrdoField";
import { OrdoTextarea } from "@/components/ordo/OrdoTextarea";
import { requestClientAI } from "@/lib/clientAi";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/hooks/useWorkspace";
import type { ClientRecord } from "@/hooks/useClients";
import type { ProjectRow } from "@/hooks/useProjects";
import { defaultTemplates, emailKinds, emailLabels, personalise, validLogo, type EmailKind, type EmailTemplate } from "../../../supabase/functions/_shared/client-email";

import { normalizeReplyTo } from "../../../supabase/functions/_shared/mail-safety";

type Brand = { sender_name: string; accent_color: string; logo_data: string | null; reply_to: string | null };
function useEmailSettings() {
 const { currentWorkspace, role } = useWorkspace();
 const id = currentWorkspace?.id;
 return useQuery({
  queryKey: ["client-email-settings", id, role],
  enabled: !!id && (role === "owner" || role === "manager"),
  queryFn: async () => {
   const [brand, templates] = await Promise.all([
    supabase.from("client_email_brand").select("*").eq("workspace_id",id!).maybeSingle(),
    supabase.from("client_email_templates").select("*").eq("workspace_id",id!),
   ]);
   if (brand.error) throw brand.error;
   if (templates.error) throw templates.error;
   const fallback: Brand = {sender_name: (currentWorkspace?.name ?? "Your business").replace(/[\x00-\x1f\x7f]/g," ").slice(0,100),accent_color:"#262626",logo_data:null,reply_to:null};
   const values = {...defaultTemplates};
   for (const item of templates.data ?? []) if (emailKinds.includes(item.kind as EmailKind)) values[item.kind as EmailKind] = {subject:item.subject,body:item.body};
   return {brand:brand.data ?? fallback,templates:values};
  }
 });
}
function EmailPreview({brand,subject,body}:{brand:Brand;subject:string;body:string}) {
 return <div className="overflow-hidden rounded-lg border border-border bg-card">
  <div className="border-b border-border px-4 py-3"><p className="text-xs text-muted-foreground">Subject</p><p className="break-words text-sm font-medium">{subject || "Subject line"}</p></div>
  <div className="p-5" style={{borderTop:"4px solid "+brand.accent_color}}>
   {validLogo(brand.logo_data) ? <img alt={brand.sender_name} src={brand.logo_data!} className="mb-5 max-h-16 max-w-40 object-contain object-left"/> : <p className="mb-5 font-semibold">{brand.sender_name}</p>}
   <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{body || "Your message"}</p>
  </div>
 </div>;
}
export function ClientEmailSettings({open,onOpenChange}:{open:boolean;onOpenChange:(open:boolean)=>void}) {
 const query = useEmailSettings();
 return <OrdoDrawer open={open} onOpenChange={onOpenChange} title="Client emails" description="Make every client email feel like your business." className="sm:max-w-xl">
  {query.isLoading ? <p className="text-sm text-muted-foreground">Loading email settings…</p> : query.isError || !query.data ? <Button variant="outline" onClick={()=>query.refetch()}>Retry loading settings</Button> : open && <SettingsForm initial={query.data}/>}
 </OrdoDrawer>;
}
function SettingsForm({initial}:{initial:{brand:Brand;templates:Record<EmailKind,EmailTemplate>}}) {
 const {currentWorkspace}=useWorkspace(); const qc=useQueryClient();
 const [brand,setBrand]=useState<Brand>(initial.brand); const [kind,setKind]=useState<EmailKind>("welcome");
 const [templates,setTemplates]=useState(initial.templates); const [busy,setBusy]=useState(false);
 const [fileBusy,setFileBusy]=useState(false);
 const template=templates[kind];
 const update=(value:Partial<EmailTemplate>)=>setTemplates(prev=>({...prev,[kind]:{...prev[kind],...value}}));
 const upload=async(file?:File)=>{
  if (!file) return;
  if (!["image/png","image/jpeg"].includes(file.type)||file.size>200000) {toast.error("Choose a PNG or JPEG logo under 200 KB.");return;}
  setFileBusy(true);
  try {const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file);});
   if(!validLogo(data))throw Error("Invalid logo image"); setBrand(prev=>({...prev,logo_data:data}));
  } catch {toast.error("Could not read logo. Choose a valid PNG or JPEG.");}finally{setFileBusy(false);}
 };
 const saveBrand=async()=>{
  if(!currentWorkspace||!brand.sender_name.trim()||busy)return;
  if(brand.reply_to?.trim()&&!normalizeReplyTo(brand.reply_to)){toast.error("Enter a valid reply-to email address.");return;}
  setBusy(true);
  try {const {error}=await supabase.from("client_email_brand").upsert({workspace_id:currentWorkspace.id,...brand,sender_name:brand.sender_name.trim(),reply_to:normalizeReplyTo(brand.reply_to)??null});if(error)throw error;
   await qc.invalidateQueries({queryKey:["client-email-settings",currentWorkspace.id]});toast.success("Branding saved");
  }catch{toast.error("Could not save branding.");}finally{setBusy(false);}
 };
 const saveTemplate=async()=>{
  if(!currentWorkspace||!template.subject.trim()||!template.body.trim()||busy)return;
  setBusy(true);
  try{const {error}=await supabase.from("client_email_templates").upsert({workspace_id:currentWorkspace.id,kind,subject:template.subject.trim(),body:template.body});if(error)throw error;
   await qc.invalidateQueries({queryKey:["client-email-settings",currentWorkspace.id]});toast.success("Template saved");
  }catch{toast.error("Could not save template.");}finally{setBusy(false);}
 };
 const vars={client_name:"Alex",business_name:brand.sender_name,project_name:"Website redesign"};
 return <Tabs defaultValue="brand" className="space-y-5">
  <TabsList className="grid h-auto w-full grid-cols-3"><TabsTrigger value="brand">Brand</TabsTrigger><TabsTrigger value="templates">Templates</TabsTrigger><TabsTrigger value="automations">Automations</TabsTrigger></TabsList>
  <TabsContent value="brand" className="space-y-4">
   <h3 className="text-sm font-semibold">Business branding</h3>
   <OrdoField label="Business name" htmlFor="email-business"><Input id="email-business" maxLength={100} value={brand.sender_name} onChange={e=>setBrand(p=>({...p,sender_name:e.target.value}))}/></OrdoField>
   <OrdoField label="Brand color" htmlFor="email-accent"><div className="flex items-center gap-3"><input id="email-accent" type="color" className="h-10 w-14 rounded border border-border bg-card p-1" value={brand.accent_color} onChange={e=>setBrand(p=>({...p,accent_color:e.target.value}))}/><span className="text-sm text-muted-foreground">{brand.accent_color.toUpperCase()}</span></div></OrdoField>
   <OrdoField label="Logo" htmlFor="email-logo"><div className="flex items-center gap-3 rounded-lg border border-dashed border-border p-3">{validLogo(brand.logo_data) ? <img src={brand.logo_data!} alt="Business logo" className="h-14 w-20 object-contain"/> : <ImagePlus className="h-8 w-8 text-muted-foreground"/>}<div className="min-w-0 flex-1"><input id="email-logo" type="file" accept="image/png,image/jpeg" disabled={busy||fileBusy} className="w-full text-xs" onChange={e=>void upload(e.target.files?.[0])}/><p className="mt-1 text-xs text-muted-foreground">PNG or JPEG, up to 200 KB.</p></div>{brand.logo_data&&<Button variant="ghost" size="sm" onClick={()=>setBrand(p=>({...p,logo_data:null}))}>Remove</Button>}</div></OrdoField>
   <OrdoField label="Reply-to email (optional)" htmlFor="email-reply-to" hint="Use an inbox your business monitors for client replies."><Input id="email-reply-to" type="email" maxLength={254} value={brand.reply_to??""} onChange={e=>setBrand(p=>({...p,reply_to:e.target.value}))}/></OrdoField>
   <p className="text-xs text-muted-foreground">Emails use Jerin’s verified sending address and your business name. Set a reply-to address to direct replies to your business inbox.</p>
   <Button disabled={busy||fileBusy||!brand.sender_name.trim()||!!(brand.reply_to?.trim()&&!normalizeReplyTo(brand.reply_to))} onClick={saveBrand}>Save branding</Button>
  </TabsContent>
  <TabsContent value="templates" className="space-y-4">
   <h3 className="text-sm font-semibold">Email templates</h3>
   <OrdoField label="Template" htmlFor="email-template"><OrdoSelect id="email-template" value={kind} onValueChange={value=>setKind(value as EmailKind)} options={emailKinds.map(k=>({value:k,label:emailLabels[k]}))}/></OrdoField>
   <OrdoField label="Subject" htmlFor="template-subject"><Input id="template-subject" maxLength={200} value={template.subject} onChange={e=>update({subject:e.target.value})}/></OrdoField>
   <OrdoField label="Message" htmlFor="template-body"><OrdoTextarea id="template-body" rows={8} maxLength={10000} value={template.body} onChange={e=>update({body:e.target.value})}/></OrdoField>
   <p className="text-xs text-muted-foreground">Personalize with {"{{client_name}}"}, {"{{business_name}}"} and {"{{project_name}}"}.</p>
   <EmailPreview brand={brand} subject={personalise(template.subject,vars)} body={personalise(template.body,vars)}/>
   <Button disabled={busy||!template.body.trim()||!template.subject.trim()} onClick={saveTemplate}>Save template</Button>
  </TabsContent>
  <TabsContent value="automations"><ClientAutomationSettings/></TabsContent>
 </Tabs>;
}
export function ClientEmailPanel({client,projects,initialProjectId}:{client:ClientRecord;projects:ProjectRow[];initialProjectId?:string|null}) {
 const settings=useEmailSettings(); const {currentWorkspace,role}=useWorkspace(); const qc=useQueryClient();
 const workspaceId=currentWorkspace?.id; const initialProject=projects.find(p=>p.id===initialProjectId);
 const [projectId,setProjectId]=useState(initialProject?.id??initialProjectId??"");
 const [kind,setKind]=useState<EmailKind>(initialProjectId?"kickoff":"welcome");
 const [composer,setComposer]=useState(!!initialProjectId);
 const [draft,setDraft]=useState<EmailTemplate|null>(null);
 const [pending,setPending]=useState(false);
 const [aiPending,setAiPending]=useState(false);
 const [aiSuggestion,setAiSuggestion]=useState<EmailTemplate|null>(null);
 const [aiError,setAiError]=useState("");
 const [attempt,setAttempt]=useState<{id:string;subject:string;body:string;kind:EmailKind;projectId:string;email:string}|null>(null);
 const history=useQuery({queryKey:["client-email-history",workspaceId,client.id,role],enabled:!!workspaceId&&(role==="owner"||role==="manager"),queryFn:async()=>{
  const {data,error}=await supabase.from("client_email_history").select("id,subject,recipient,status,created_at,body").eq("workspace_id",workspaceId!).eq("client_id",client.id).order("created_at",{ascending:false}).limit(50);
  if(error)throw error;return data??[];
 }});
 const selectedProject=projects.find(p=>p.id===projectId);
 const jobs=useAutomationJobs(client.id);
 const automationOwnsDraft=!attempt && jobs.data?.some(j=>j.kind===kind && (kind==="welcome"||j.project_id===selectedProject?.id) && ["queued","sending","sent","uncertain"].includes(j.status));
 const branded=settings.data?.brand;
 const vars={client_name:client.contact_name||client.name,business_name:branded?.sender_name??"",project_name:selectedProject?.name??""};
 const template=settings.data?.templates[kind];
 const message=draft??(template?{subject:personalise(template.subject,vars).replace(/[\r\n]/g," "),body:personalise(template.body,vars)}:null);
 const eligible= !automationOwnsDraft && !!client.email && !!branded && !!message && !!message.subject.trim() && message.subject.length<=200 && !!message.body.trim() && message.body.length<=10000 && (!["kickoff","completion"].includes(kind)||!!selectedProject);
 async function draftWithAI(){
  if(!workspaceId||aiPending||pending||attempt||automationOwnsDraft)return;
  setAiPending(true);setAiSuggestion(null);setAiError("");
  try{const result=await requestClientAI({workspaceId,clientId:client.id,projectId:selectedProject?.id??null,mode:"draft",kind});if(result.mode!=="draft")throw Error("Unexpected AI response");setAiSuggestion({subject:result.subject,body:result.body});}
  catch(e){setAiError(e instanceof Error?e.message:"Could not draft email.");}finally{setAiPending(false);}
 }
 async function send() {
  if(pending||aiPending||!eligible||!message||!workspaceId||!client.email)return;
  const request=attempt??{id:crypto.randomUUID(),subject:message.subject.trim(),body:message.body,kind,projectId:selectedProject?.id??"",email:client.email};
  setAttempt(request);setPending(true);
  try{
   const {data,error}=await supabase.functions.invoke("send-client-email",{body:{workspaceId,clientId:client.id,projectId:request.projectId||null,requestId:request.id,kind:request.kind,expectedEmail:request.email,subject:request.subject,message:request.body}});
   if(error){let detail="Sending could not be confirmed. Check history before trying again.";try{const result=await error.context?.json();if(result?.error)detail=result.error;}catch{}throw Error(detail);}
   if(!data?.success)throw Error(data?.error??"Sending could not be confirmed.");
   toast.success("Email accepted for sending");setAttempt(null);setDraft(null);setComposer(false);
  }catch(e){toast.error(e instanceof Error?e.message:"Sending could not be confirmed.");}
  finally{setPending(false);void qc.invalidateQueries({queryKey:["client-email-history",workspaceId,client.id]});void qc.invalidateQueries({queryKey:["client-email-automation-jobs",workspaceId]});}
 }
 return <section className="space-y-4">
  <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Communication</h3><Button type="button" size="sm" variant="outline" disabled={pending||aiPending||!client.email||!!attempt} onClick={()=>{setComposer(p=>!p);setAiSuggestion(null);setAiError("");}}><Mail className="mr-1.5 h-4 w-4"/>{composer?"Close draft":"Send email"}</Button></div>
  {!client.email&&<p className="text-xs text-muted-foreground">Save the client's email address to send messages.</p>}
  {composer&&<div className="space-y-3 rounded-lg border border-border p-3">
   {settings.isLoading ? <p className="text-sm text-muted-foreground">Loading templates…</p> : settings.isError||!branded||!message ? <Button variant="outline" onClick={()=>settings.refetch()}>Retry loading templates</Button> : <>
    <p className="break-all text-xs text-muted-foreground">To: {client.email??"No email address"}{branded.reply_to&&<> · Replies to: {branded.reply_to}</>}</p>
    <OrdoField label="Template" htmlFor="compose-kind"><OrdoSelect id="compose-kind" value={kind} disabled={!!attempt||aiPending} onValueChange={value=>{setKind(value as EmailKind);setDraft(null);setAiSuggestion(null);setAiError("");}} options={emailKinds.map(k=>({value:k,label:emailLabels[k]}))}/></OrdoField>
    <OrdoField label="Related project" htmlFor="compose-project"><OrdoSelect id="compose-project" value={selectedProject?.id??"none"} disabled={!!attempt||aiPending} onValueChange={value=>{setProjectId(value==="none"?"":value);setDraft(null);setAiSuggestion(null);setAiError("");}} options={[{value:"none",label:"None"},...projects.map(p=>({value:p.id,label:p.name}))]}/></OrdoField>
    <div className="space-y-2 rounded-small border border-border bg-muted/30 p-3">
     <Button type="button" variant="outline" size="sm" disabled={!!attempt||pending||aiPending||!!automationOwnsDraft||(["kickoff","completion"].includes(kind)&&!selectedProject)} onClick={()=>void draftWithAI()}>{aiPending?<Loader2 className="mr-1.5 h-4 w-4 animate-spin"/>:<Sparkles className="mr-1.5 h-4 w-4"/>}{aiPending?"Drafting…":"Draft with AI"}</Button>
     <p className="text-xs text-muted-foreground">Shares client and project names, status and email activity metadata with the configured AI provider. Your existing email text and addresses are not included.</p>
     {aiError&&<p role="alert" className="text-xs text-destructive">{aiError}</p>}
     {aiSuggestion&&<div className="space-y-2"><p className="break-words text-sm font-medium">{aiSuggestion.subject}</p><p className="whitespace-pre-wrap break-words text-sm">{aiSuggestion.body}</p><p className="text-xs text-muted-foreground">Review the suggested draft before replacing your message. Nothing is sent automatically.</p><div className="flex flex-wrap gap-2"><Button type="button" size="sm" disabled={!!attempt||pending} onClick={()=>{setDraft(aiSuggestion);setAiSuggestion(null);}}>Use draft</Button><Button type="button" size="sm" variant="ghost" onClick={()=>setAiSuggestion(null)}>Discard</Button></div></div>}
    </div>
    <OrdoField label="Subject" htmlFor="compose-subject"><Input id="compose-subject" maxLength={200} disabled={!!attempt} value={message.subject} onChange={e=>setDraft({...message,subject:e.target.value})}/></OrdoField>
    <OrdoField label="Message" htmlFor="compose-message"><OrdoTextarea id="compose-message" maxLength={10000} rows={7} disabled={!!attempt} value={message.body} onChange={e=>setDraft({...message,body:e.target.value})}/></OrdoField>
    <EmailPreview brand={branded} subject={message.subject} body={message.body}/>
    {automationOwnsDraft&&<p role="status" className="rounded-small border border-border bg-muted/40 p-3 text-xs text-muted-foreground">This lifecycle email is already scheduled or has been handled by automation. Use a custom email if you need to send a separate message.</p>}
    {attempt&&<p className="text-xs text-muted-foreground">This send may already have been accepted. Retrying checks the same request, without sending a duplicate.</p>}
    <Button type="button" disabled={pending||aiPending||!eligible} onClick={()=>void send()}>{pending?"Sending…":attempt?"Check / retry same request":"Send email now"}</Button>
    {attempt&&!pending&&<Button type="button" variant="ghost" onClick={()=>{setAttempt(null);setComposer(false);setDraft(null);}}>Close and review history</Button>}
   </>}
  </div>}
  {history.isLoading?<p className="text-sm text-muted-foreground">Loading history…</p>:history.isError?<Button size="sm" variant="outline" onClick={()=>history.refetch()}>Retry history</Button>:!history.data?.length?<p className="text-sm text-muted-foreground">No emails sent to this client yet.</p>:<div className="divide-y divide-border rounded-lg border border-border">{history.data.map(item=><details key={item.id} className="p-3"><summary className="cursor-pointer list-none text-sm"><span className="block break-words font-medium">{item.subject}</span><span className="text-xs text-muted-foreground">{item.status==="sent"?"Accepted by email server":item.status==="sending"?"Sending / needs review":item.status==="uncertain"?"Delivery uncertain":"Failed"} · {new Date(item.created_at).toLocaleString()}</span></summary><p className="mt-2 break-all text-xs text-muted-foreground">To: {item.recipient}</p><p className="mt-2 whitespace-pre-wrap break-words text-sm">{item.body}</p></details>)}</div>}
  <AutomationActivity clientId={client.id}/>
 </section>;
}
