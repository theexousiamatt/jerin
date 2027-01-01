/** Canonical application origins. An isolated Jerin project cannot fall back to production. */
const PRODUCTION_APP_URL = "https://workspace.usejerin.app";
const STAGING_APP_URL = "https://staging.usejerin.app";
export function resolveEdgeAppUrl(configured: string | undefined, supabaseUrl: string | undefined): string {
  let hostname = "";
  try { hostname = new URL(supabaseUrl ?? "").hostname; } catch { /* unknown environment */ }
  if (hostname === "hvnstyscziykayzadnzn.supabase.co") return STAGING_APP_URL;
  if (hostname === "ilvqopsvyacegotplstw.supabase.co") return PRODUCTION_APP_URL;
  return configured?.trim().replace(/\/+$/, "") || PRODUCTION_APP_URL;
}
export const APP_URL = (() => {
  try {
    // Keep Node and Deno test contexts compatible.
    const env = (globalThis as { Deno?: { env?: { get?: (key: string) => string | undefined } } }).Deno?.env;
    return resolveEdgeAppUrl(env?.get?.("APP_URL"), env?.get?.("SUPABASE_URL"));
  } catch { return PRODUCTION_APP_URL; }
})();

/** Build an absolute application URL from a path and optional query params. */
export function buildAppUrl(
  path: string,
  params?: Record<string, string | number | undefined | null>,
): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(normalizedPath, `${APP_URL}/`);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

/** Deep link to a project, optionally opening a specific task drawer. */
export function projectUrl(projectId: string, taskId?: string): string {
  return buildAppUrl(`/projects/${projectId}`, taskId ? { task: taskId } : undefined);
}

/** Deep link to the workspace invitation acceptance flow. */
export function inviteUrl(token: string): string {
  return buildAppUrl("/auth/invite", { token });
}
