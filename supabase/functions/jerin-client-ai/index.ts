import {createClient} from 'npm:@supabase/supabase-js@2.105.1';
import {validAiRequest,assistantSystem,aiTool,parseAiResult} from '../_shared/client-ai.ts';
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json'};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers});
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 try{
  const token=req.headers.get('Authorization')?.replace(/^Bearer\s+/i,'');
  if(!token)return reply({error:'Authentication required'},401);
  const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const {data:auth,error:authError}=await admin.auth.getUser(token);
  if(authError||!auth.user)return reply({error:'Authentication required'},401);
  const request:unknown=await req.json().catch(()=>null);
  if(!validAiRequest(request))return reply({error:'Invalid AI request'},400);
  const {workspaceId,clientId,projectId,mode,kind,question}=request;
  const {data:allowed,error:permissionError}=await admin.rpc('can_manage_workspace',{_workspace_id:workspaceId,_user_id:auth.user.id});
  if(permissionError||!allowed)return reply({error:'Client access denied'},403);
  if(Deno.env.get('JERIN_CLIENT_AI_ENABLED')!=='true')return reply({error:'Jerin AI is not enabled yet'},503);
  const apiKey=Deno.env.get('AI_API_KEY'),apiUrl=Deno.env.get('AI_API_URL'),model=Deno.env.get('AI_MODEL');
  if(!apiKey||!apiUrl||!model||!apiUrl.startsWith('https://'))return reply({error:'AI service is not configured'},503);
  // Recipient addresses, email subjects/bodies, comments, attachments and user profiles are never selected.
  const [client,workspace,brand,projects,emails,selected]=await Promise.all([
   admin.from('clients').select('name,contact_name,created_at').eq('workspace_id',workspaceId).eq('id',clientId).maybeSingle(),
   admin.from('workspaces').select('name').eq('id',workspaceId).maybeSingle(),
   admin.from('client_email_brand').select('sender_name').eq('workspace_id',workspaceId).maybeSingle(),
   admin.from('projects').select('id,name,status,health,progress,due_date,updated_at',{count:'exact'}).eq('workspace_id',workspaceId).eq('client_record_id',clientId).is('archived_at',null).order('updated_at',{ascending:false}).limit(20),
   admin.from('client_email_history').select('kind,status,created_at').eq('workspace_id',workspaceId).eq('client_id',clientId).order('created_at',{ascending:false}).limit(8),
   projectId?admin.from('projects').select('id,name,status,health,progress,due_date,updated_at').eq('workspace_id',workspaceId).eq('client_record_id',clientId).eq('id',projectId).is('archived_at',null).maybeSingle():Promise.resolve({data:null,error:null})
  ]);
  if([client,workspace,brand,projects,emails,selected].some(x=>x.error))return reply({error:'Client context unavailable'},503);
  if(!client.data||!workspace.data||(projectId&&!selected.data))return reply({error:'Client or project unavailable'},404);
  if(mode==='draft'&&kind==='completion'&&selected.data?.status!=='completed')return reply({error:'Mark the project complete before drafting a completion announcement. You can draft a custom update instead.'},409);
  const {data:quota,error:quotaError}=await admin.rpc('jerin_claim_ai_request',{_workspace_id:workspaceId,_actor_id:auth.user.id,_feature:'client_assistant'});
  if(quotaError)return reply({error:'AI usage controls unavailable'},503);
  if(!quota)return reply({error:'AI request limit reached. Please try again later'},429);
  const projectFacts=(p:Record<string,unknown>)=>({name:String(p.name??'').slice(0,200),status:p.status,health:p.health,progress:p.progress,due_date:p.due_date,updated_at:p.updated_at});
  const context={
   today:new Date().toISOString().slice(0,10),
   business:String(brand.data?.sender_name??workspace.data.name).slice(0,100),
   client:{name:String(client.data.name).slice(0,160),contact_name:String(client.data.contact_name??'').slice(0,160),created_at:client.data.created_at},
   projects:(projects.data??[]).map(projectFacts),project_count:projects.count??null,selected_project:selected.data?projectFacts(selected.data):null,
   recent_email_attempts:emails.data??[],
   data_note:'Limited to 20 recent unarchived projects and 8 recent email attempts; no incoming messages or email content. Progress is the saved project progress, not an independent audit.'
  };
  const response=await fetch(apiUrl,{method:'POST',redirect:'error',signal:AbortSignal.timeout(25000),headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
   body:JSON.stringify({model,messages:[{role:'system',content:assistantSystem},{role:'user',content:JSON.stringify({mode,email_kind:kind??null,question:question??'',context})}],tools:[aiTool(mode)],tool_choice:{type:'function',function:{name:'return_client_assistance'}},max_tokens:1200})});
  if(response.status===429||response.status===402)return reply({error:'AI provider limit reached. Try again later'},429);
  if(!response.ok)return reply({error:'AI provider unavailable. Try again later'},503);
  const data=await response.json();
  const call=data.choices?.[0]?.message?.tool_calls?.[0];
  if(call?.function?.name!=='return_client_assistance')return reply({error:'The AI response could not be validated. Try again'},502);
  const result=parseAiResult(mode,call.function.arguments);
  return reply({result});
 }catch{return reply({error:'Could not generate a reliable AI response. Try again.'},503);}
});
