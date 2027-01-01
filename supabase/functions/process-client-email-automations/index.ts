import {createClient} from 'npm:@supabase/supabase-js@2.105.1';
import nodemailer from 'npm:nodemailer@10.0.16';
import { isAllowedMailRecipient, normalizeReplyTo } from '../_shared/mail-safety.ts';
import {defaultTemplates,personalise,emailHtml,validLogo,type EmailKind} from '../_shared/client-email.ts';

const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
async function equalSecret(a:string,b:string){
 const encoder=new TextEncoder();
 const [x,y]=await Promise.all([a,b].map(s=>crypto.subtle.digest('SHA-256',encoder.encode(s))));
 const xb=new Uint8Array(x),yb=new Uint8Array(y);let delta=0;
 for(let i=0;i<xb.length;i++)delta|=xb[i]^yb[i];
 return delta===0;
}
Deno.serve(async req=>{
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 const secret=Deno.env.get('JERIN_AUTOMATION_WORKER_SECRET');
 const supplied=req.headers.get('Authorization')?.replace(/^Bearer\s+/i,'')??'';
 if(!secret||secret.length<32||!supplied||supplied.length>1024||!await equalSecret(secret,supplied))return reply({error:'Unauthorized'},401);
 if(Deno.env.get('JERIN_CLIENT_EMAIL_ENABLED')!=='true'||Deno.env.get('JERIN_EMAIL_AUTOMATIONS_ENABLED')!=='true')return reply({enabled:false});
 const user=Deno.env.get('SMTP_USER'),password=Deno.env.get('SMTP_PASSWORD');
 const fromAddress = Deno.env.get('JERIN_CLIENT_FROM_EMAIL')?.trim() || user;
 if (!user || !password || !fromAddress || !/^[^\s@<>,";]+@[^\s@<>,";]+\.[^\s@<>,";]+$/.test(fromAddress))return reply({error:'Email transport unavailable'},503);
 const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
 const {error:reconcileError}=await admin.rpc('jerin_reconcile_automations');
 if(reconcileError)return reply({error:'Queue reconciliation unavailable'},503);
 const {data:jobs,error:jobsError}=await admin.from('client_email_automation_jobs').select('id,workspace_id,client_id,project_id,kind,recipient_at_event')
  .eq('status','queued').lte('available_at',new Date().toISOString()).order('available_at').limit(3);
 if(jobsError)return reply({error:'Queue unavailable'},503);
 let sent=0,skipped=0,errors=0;
 for(const job of jobs??[]){
  if (!isAllowedMailRecipient(job.recipient_at_event, Deno.env.get('SUPABASE_URL'), Deno.env.get('JERIN_TEST_RECIPIENT'))) {skipped++;continue;}
  let claimed=false,attempted=false;
  try{
   const [client,project,workspace,brand,template]=await Promise.all([
    admin.from('clients').select('name,contact_name').eq('workspace_id',job.workspace_id).eq('id',job.client_id).maybeSingle(),
    job.project_id?admin.from('projects').select('name').eq('workspace_id',job.workspace_id).eq('id',job.project_id).maybeSingle():Promise.resolve({data:null,error:null}),
    admin.from('workspaces').select('name').eq('id',job.workspace_id).maybeSingle(),
    admin.from('client_email_brand').select('*').eq('workspace_id',job.workspace_id).maybeSingle(),
    admin.from('client_email_templates').select('subject,body').eq('workspace_id',job.workspace_id).eq('kind',job.kind).maybeSingle()
   ]);
   if([client,project,workspace,brand,template].some(r=>r.error)||!client.data||!workspace.data)throw Error('Cannot prepare job');
   const sender=String(brand.data?.sender_name??workspace.data.name).replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,100)||'Jerin';
   const vars={client_name:client.data.contact_name||client.data.name,business_name:sender,project_name:project.data?.name??''};
   const draft=template.data??defaultTemplates[job.kind as EmailKind];
   const subject=personalise(draft.subject,vars).replace(/[\x00-\x1f\x7f]/g,' ').trim();
   const body=personalise(draft.body,vars);
   const logo=validLogo(brand.data?.logo_data)?String(brand.data.logo_data):null;
   const {data:claim,error:claimError}=await admin.rpc('jerin_claim_automation',{_id:job.id,_subject:subject,_body:body,_sender_name:sender});
   if(claimError||!claim)throw Error('Cannot claim job');
   if(claim.state!=='claimed'){skipped++;continue;}
   claimed=true;
   if (!isAllowedMailRecipient(claim.recipient, Deno.env.get('SUPABASE_URL'), Deno.env.get('JERIN_TEST_RECIPIENT'))) throw Error('Recipient is not approved for staging email');
   const transport=nodemailer.createTransport({host:Deno.env.get('SMTP_HOST')??'smtp.hostinger.com',port:465,secure:true,auth:{user,pass:password},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,disableFileAccess:true,disableUrlAccess:true});
   try{
    attempted=true;
    const result=await transport.sendMail({from:{name:sender,address:fromAddress},replyTo:normalizeReplyTo(brand.data?.reply_to),to:claim.recipient,subject,text:body,html:emailHtml(body,sender,brand.data?.accent_color??'#262626',!!logo),
     attachments:logo?[{filename:logo.startsWith('data:image/png')?'logo.png':'logo.jpg',content:logo.split(',')[1],encoding:'base64',cid:'jerin-brand-logo',contentDisposition:'inline'}]:[]});
    if(!result.accepted?.length)throw Error('SMTP rejected');
   }finally{transport.close();}
   const {data:finished,error:finishError}=await admin.rpc('jerin_finish_automation',{_id:job.id,_status:'sent'});
   if(finishError||!finished)throw Error('Delivery history needs review');
   sent++;
  }catch{
   errors++;
   if(claimed)await admin.rpc('jerin_finish_automation',{_id:job.id,_status:attempted?'uncertain':'failed'}).then(()=>{},()=>{});
   else await admin.rpc('jerin_defer_automation',{_id:job.id}).then(()=>{},()=>{});
   // Only pre-claim preparation can be retried; an uncertain SMTP attempt cannot.
  }
 }
 return reply({processed:(jobs??[]).length,sent,skipped,errors});
});
