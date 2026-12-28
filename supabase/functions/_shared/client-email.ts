export const emailKinds = ["welcome", "kickoff", "completion", "custom"] as const;
export type EmailKind = typeof emailKinds[number];
export type EmailTemplate = { subject: string; body: string };
export const emailLabels: Record<EmailKind, string> = { welcome: "Client welcome", kickoff: "Project kickoff", completion: "Project completion", custom: "Custom email" };
export const defaultTemplates: Record<EmailKind, EmailTemplate> = {
 welcome: { subject: "Welcome to {{business_name}}", body: "Hi {{client_name}},\n\nWelcome to {{business_name}}! We are delighted to have you with us and look forward to working together.\n\nIf you have any questions, please get in touch.\n\nThe {{business_name}} team" },
 kickoff: { subject: "Let’s get started on {{project_name}}", body: "Hi {{client_name}},\n\nCongratulations on kicking off {{project_name}}! We are excited to bring this project to life together.\n\nWe will keep you informed as we make progress.\n\nThe {{business_name}} team" },
 completion: { subject: "{{project_name}} is complete", body: "Hi {{client_name}},\n\nWe are pleased to let you know that {{project_name}} is complete. Thank you for trusting us with your project.\n\nThe {{business_name}} team" },
 custom: { subject: "An update from {{business_name}}", body: "Hi {{client_name}},\n\n\n\nThe {{business_name}} team" }
};
export function personalise(value: string, values: { client_name: string; business_name: string; project_name: string }) {
 return value.replace(/\{\{(client_name|business_name|project_name)\}\}/g, (_, key: keyof typeof values) => values[key]);
}
export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]!);
export function validLogo(value: string | null | undefined): boolean {
 if (!value || value.length > 280000) return false;
 const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
 if (!match) return false;
 try { const bytes = atob(match[2]); return match[1] === "png" ? bytes.startsWith("\x89PNG\r\n\x1a\n") : bytes.startsWith("\xff\xd8\xff"); } catch { return false; }
}
export function emailHtml(body: string, name: string, color: string, hasLogo: boolean) {
 const accent = /^#[0-9a-f]{6}$/i.test(color) ? color : "#262626";
 return '<!DOCTYPE html><html><body style="margin:0;background:#f5f5f5;font-family:Arial,sans-serif;color:#222"><div style="max-width:600px;margin:24px auto;background:#fff;padding:32px;border-top:4px solid '+accent+';border-radius:8px">'+
 (hasLogo ? '<img src="cid:jerin-brand-logo" alt="'+escapeHtml(name)+'" style="max-width:160px;max-height:64px;margin-bottom:24px">' : '<p style="font-weight:bold;margin:0 0 24px">'+escapeHtml(name)+'</p>')+
 '<div style="line-height:1.65;font-size:15px;white-space:pre-wrap">'+escapeHtml(body).replace(/\r?\n/g,"<br>")+'</div></div></body></html>';
}
