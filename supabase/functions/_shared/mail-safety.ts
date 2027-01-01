/** Staging can transmit email only to an explicitly configured QA recipient. */
const STAGING_REF = "hvnstyscziykayzadnzn";
export function isStagingProject(supabaseUrl: string | undefined): boolean {
  try { return new URL(supabaseUrl ?? "").hostname === `${STAGING_REF}.supabase.co`; }
  catch { return false; }
}
export function isAllowedMailRecipient(recipient: string, supabaseUrl: string | undefined, approvedRecipient: string | undefined): boolean {
  const approved = approvedRecipient?.trim().toLowerCase();
  if (!isStagingProject(supabaseUrl) && !approved) return true;
  return Boolean(approved && recipient.trim().toLowerCase() === approved);
}
export function resolveMailSender(user: string | undefined, dedicatedSender: string | undefined, clientSender?: string): string | undefined {
  const address = dedicatedSender?.trim() || clientSender?.trim() || user?.trim();
  return address && /^[^\s@<>,";]+@[^\s@<>,";]+\.[^\s@<>,";]+$/.test(address) ? address : undefined;
}

/** A workspace reply address never changes the verified sending domain. */
export function normalizeReplyTo(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const address = value.trim();
  return address.length <= 254 && /^[^\s@<>,";\x00-\x1f\x7f]+@[^\s@<>,";\x00-\x1f\x7f]+\.[^\s@<>,";\x00-\x1f\x7f]+$/.test(address) ? address : undefined;
}
