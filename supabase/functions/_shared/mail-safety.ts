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

/** Keep platform notifications separate from workspace-branded client mail. */
export function resolveNotificationSmtp(read: (name: string) => string | undefined) {
  const dedicated = {
    host: read("JERIN_NOTIFICATION_SMTP_HOST"),
    user: read("JERIN_NOTIFICATION_SMTP_USER"),
    password: read("JERIN_NOTIFICATION_SMTP_PASSWORD"),
    from: read("JERIN_NOTIFICATION_FROM_EMAIL"),
  };
  if (Object.values(dedicated).some(value => value !== undefined)) {
    const fromAddress = resolveMailSender(undefined, dedicated.from);
    if (!dedicated.host?.trim() || !dedicated.user?.trim() || !dedicated.password || !fromAddress) return undefined;
    return { host: dedicated.host.trim(), user: dedicated.user.trim(), password: dedicated.password, fromAddress };
  }
  const user = read("SMTP_USER"), password = read("SMTP_PASSWORD");
  const fromAddress = resolveMailSender(user, read("JERIN_TRANSACTIONAL_FROM_EMAIL"), read("JERIN_CLIENT_FROM_EMAIL"));
  if (!user || !password || !fromAddress) return undefined;
  return { host: read("SMTP_HOST")?.trim() || "smtp.hostinger.com", user, password, fromAddress };
}
