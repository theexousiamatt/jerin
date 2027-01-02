import { JerinNavIcon } from "@/components/brand/JerinNavIcon";
import {useEffect,useState,type FormEvent} from "react";
import {Link} from "react-router-dom";
import {ClientEmailPanel} from "@/components/clients/ClientEmail";
import {Loader2,Plus,Mail,FolderKanban} from "lucide-react";
import {toast} from "sonner";
import {OrdoDrawer} from "@/components/ordo/OrdoDrawer";
import {OrdoField} from "@/components/ordo/OrdoField";
import {OrdoInput} from "@/components/ordo/OrdoInput";
import {Button} from "@/components/ui/button";
import {Tabs,TabsList,TabsTrigger,TabsContent} from "@/components/ui/tabs";
import {useSaveClient,type ClientRecord,type ClientDraft} from "@/hooks/useClients";
import type {ProjectRow} from "@/hooks/useProjects";

type Props={open:boolean;onOpenChange:(open:boolean)=>void;client?:ClientRecord|null;projects:ProjectRow[];initialProjectId?:string|null;onSaved?:(client:ClientRecord)=>void};
const emptyDraft:ClientDraft={name:"",email:"",contact_name:""};
export function ClientRecordDrawer({open,onOpenChange,client,projects,initialProjectId,onSaved}:Props){
 const [draft,setDraft]=useState<ClientDraft>(emptyDraft);
 const [tab,setTab]=useState(initialProjectId?"communication":"details");
 const save=useSaveClient();
 useEffect(()=>{if(open){setDraft(client?{name:client.name,email:client.email??"",contact_name:client.contact_name??""}:emptyDraft);setTab(initialProjectId?"communication":"details");}},[open,client,initialProjectId]);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(save.isPending||!draft.name.trim())return;
  try{const record=await save.mutateAsync({id:client?.id,draft});toast.success(client?"Client updated":"Client added");if(onSaved)onSaved(record);else onOpenChange(false);}
  catch(error){toast.error(error instanceof Error?error.message:"Could not save client. Please try again.");}
 }
 const details=<form id="jerin-client-form" onSubmit={submit} className="space-y-5">
  <OrdoField label="Client or business name" htmlFor="crm-name"><OrdoInput id="crm-name" required maxLength={160} placeholder="e.g. Inspirare Studio" value={draft.name} onChange={e=>setDraft(prev=>({...prev,name:e.target.value}))}/></OrdoField>
  <OrdoField label="Email address (optional)" htmlFor="crm-email"><OrdoInput id="crm-email" type="email" maxLength={254} placeholder="hello@business.com" value={draft.email} onChange={e=>setDraft(prev=>({...prev,email:e.target.value}))}/></OrdoField>
  <OrdoField label="Contact person (optional)" htmlFor="crm-contact"><OrdoInput id="crm-contact" maxLength={160} placeholder="Full name" value={draft.contact_name} onChange={e=>setDraft(prev=>({...prev,contact_name:e.target.value}))}/></OrdoField>
 </form>;
 return <OrdoDrawer open={open} onOpenChange={next=>{if(!save.isPending)onOpenChange(next);}} title={client?client.name:"New client"} description={client?"Manage your relationship, projects and communication.":"Add a client without inviting them to Jerin."} className="sm:max-w-lg"
 footer={<><Button variant="outline" disabled={save.isPending} onClick={()=>onOpenChange(false)}>{client?"Close":"Cancel"}</Button>{(!client||tab==="details")&&<Button type="submit" form="jerin-client-form" disabled={save.isPending||!draft.name.trim()}>{save.isPending&&<Loader2 className="mr-2 h-4 w-4 animate-spin"/>}{client?"Save changes":"Add client"}</Button>}</>}>
 {!client?details:<Tabs value={tab} onValueChange={setTab} className="space-y-5">
  <div className="grid grid-cols-2 gap-2"><Button variant="outline" onClick={()=>setTab("communication")}><Mail className="mr-1.5 h-4 w-4"/>Email client</Button><Button asChild variant="outline"><Link to={"/ask-jerin?client="+client.id} onClick={()=>onOpenChange(false)}><JerinNavIcon name="ask-jerin" size={20} className="mr-1.5"/>Ask Jerin</Link></Button></div>
  <TabsList className="grid h-auto w-full grid-cols-3"><TabsTrigger value="details">Details</TabsTrigger><TabsTrigger value="projects">Projects ({projects.length})</TabsTrigger><TabsTrigger value="communication">Emails</TabsTrigger></TabsList>
  <TabsContent value="details">{details}</TabsContent>
  <TabsContent value="projects" className="space-y-3">
   <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Client projects</h3><Button asChild size="sm"><Link to={"/projects?new=1&client="+client.id} onClick={()=>onOpenChange(false)}><Plus className="mr-1 h-4 w-4"/>New project</Link></Button></div>
   {!projects.length?<div className="rounded-panel border border-border p-5 text-center"><FolderKanban className="mx-auto h-5 w-5 text-muted-foreground"/><p className="mt-2 text-sm text-muted-foreground">No projects linked to this client yet.</p></div>:<div className="divide-y divide-border rounded-small border border-border">{projects.map(project=><Link key={project.id} to={"/projects/"+project.id} onClick={()=>onOpenChange(false)} className="block p-3 text-sm font-medium hover:bg-muted/40">{project.name}<span className="mt-1 block text-xs font-normal capitalize text-muted-foreground">{project.status.replace(/_/g," ")} · {project.progress}% complete</span></Link>)}</div>}
  </TabsContent>
  <TabsContent forceMount value="communication" className="data-[state=inactive]:hidden"><ClientEmailPanel client={client} projects={projects} initialProjectId={initialProjectId}/></TabsContent>
 </Tabs>}
 </OrdoDrawer>;
}
