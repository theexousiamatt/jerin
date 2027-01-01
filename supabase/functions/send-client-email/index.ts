import { createClient } from 'npm:@supabase/supabase-js@2.105.1';
import nodemailer from 'npm:nodemailer@10.0.16';
import { isAllowedMailRecipient, normalizeReplyTo } from '../_shared/mail-safety.ts';
import { emailHtml, emailKinds, validLogo } from '../_shared/client-email.ts';
const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Content-Type': 'application/json' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
Deno.serve(async req => {
 if (req.method === 'OPTIONS') return new Response(null, {headers});
 if (req.method !== 'POST') return reply({error:'Method not allowed'},405);
 const admin = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
 let id: string | undefined; let attempted = false;
 try {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i,'');
  if (!token) return reply({error:'Authentication required'},401);
  const {data:auth,error:authError} = await admin.auth.getUser(token);
  if (authError || !auth.user) return reply({error:'Authentication required'},401);
  const body = await req.json().catch(()=>null);
  if (!body || ![body.workspaceId,body.clientId,body.requestId].every(v=>typeof v==='string' && uuid.test(v))
    || (body.projectId != null && (typeof body.projectId!=='string'||!uuid.test(body.projectId)))
    || !emailKinds.includes(body.kind) || typeof body.expectedEmail!=='string' || body.expectedEmail.length>254
    || typeof body.subject!=='string' || !body.subject.trim() || body.subject.length>200 || /[\r\n\x00-\x1f\x7f]/.test(body.subject)
    || typeof body.message!=='string' || !body.message.trim() || body.message.length>10000) return reply({error:'Invalid email draft'},400);
  const {data:allowed,error:permissionError} = await admin.rpc('can_manage_workspace',{_workspace_id:body.workspaceId,_user_id:auth.user.id});
  if (permissionError || !allowed) return reply({error:'Client email access denied'},403);
  if (Deno.env.get('JERIN_CLIENT_EMAIL_ENABLED') !== 'true') return reply({error:'Client email sending is not enabled yet'},503);
  if (!isAllowedMailRecipient(body.expectedEmail, Deno.env.get('SUPABASE_URL'), Deno.env.get('JERIN_TEST_RECIPIENT'))) return reply({error:'Recipient is not approved for staging email'},403);
  const user = Deno.env.get('SMTP_USER'), password = Deno.env.get('SMTP_PASSWORD');
  const fromAddress = Deno.env.get('JERIN_CLIENT_FROM_EMAIL')?.trim() || user;
  if (!user || !password || !fromAddress || !/^[^\s@<>,";]+@[^\s@<>,";]+\.[^\s@<>,";]+$/.test(fromAddress)) return reply({error:'Email service unavailable'},503);
  const {data:brand,error:brandError} = await admin.from('client_email_brand').select('*').eq('workspace_id',body.workspaceId).maybeSingle();
  const {data:ws,error:wsError} = await admin.from('workspaces').select('name').eq('id',body.workspaceId).single();
  if (brandError || wsError || !ws) return reply({error:'Branding unavailable'},503);
  const sender = String(brand?.sender_name ?? ws.name).replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,100) || 'Jerin';
  const logo = validLogo(brand?.logo_data) ? String(brand.logo_data) : null;
  const {data:claim,error:claimError} = await admin.rpc('jerin_claim_client_email',{
   _workspace_id:body.workspaceId,_actor_id:auth.user.id,_client_id:body.clientId,_project_id:body.projectId??null,
   _request_id:body.requestId,_kind:body.kind,_expected_email:body.expectedEmail,_subject:body.subject.trim(),_body:body.message,_sender_name:sender
  });
  if (claimError || !claim) return reply({error:'Delivery tracking unavailable'},503);
  if (claim.state==='sent') return reply({success:true,alreadySent:true});
  if (claim.state!=='claimed') return reply({error:({automation_pending:'This lifecycle email is already scheduled or handled by automation. Choose a custom email for a separate message.',denied:'Client or project unavailable',recipient_changed:'Client email changed or is unavailable; refresh the draft',suppressed:'Recipient has opted out of app emails',limited:'Email limit reached. Try later',sending:'Email is in progress or needs review. Do not resend',uncertain:'Delivery is uncertain. Do not resend',failed:'Previous attempt failed. Review history before preparing a new draft',conflict:'This send request was already used for another draft'} as Record<string,string>)[claim.state] ?? 'Email could not be sent'},409);
  id=claim.id;
  if (!isAllowedMailRecipient(claim.recipient, Deno.env.get('SUPABASE_URL'), Deno.env.get('JERIN_TEST_RECIPIENT'))) throw Error('Recipient is not approved for staging email');
  const transport=nodemailer.createTransport({host:Deno.env.get('SMTP_HOST')??'smtp.hostinger.com',port:465,secure:true,auth:{user,pass:password},connectionTimeout:15000,greetingTimeout:15000,socketTimeout:25000,disableFileAccess:true,disableUrlAccess:true});
  try {
   attempted=true;
   const result=await transport.sendMail({from:{name:sender,address:fromAddress},replyTo:normalizeReplyTo(brand?.reply_to),to:claim.recipient,subject:body.subject.trim(),text:body.message,
    html:emailHtml(body.message,sender,brand?.accent_color??'#262626',!!logo),
    attachments:logo?[{filename:logo.startsWith('data:image/png')?'logo.png':'logo.jpg',content:logo.split(',')[1],encoding:'base64',cid:'jerin-brand-logo',contentDisposition:'inline'}]:[]});
   if (!result.accepted?.length) throw Error('SMTP rejected');
  } finally {transport.close();}
  const {data:finished,error:finishError}=await admin.rpc('jerin_finish_client_email',{_id:id,_status:'sent'});
  if (finishError || !finished) return reply({error:'SMTP accepted the message, but history needs review. Do not resend'},503);
  return reply({success:true});
 } catch {
  if (id) await admin.rpc('jerin_finish_client_email',{_id:id,_status:attempted?'uncertain':'failed'});
  return reply({error:attempted?'Delivery could not be confirmed. Check history before sending again':'Could not prepare email'},503);
 }
});
