import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

/** The nine editable Figma icon masters on the Jerin brand presentation (28:534). */
export type JerinNavIconName = "overview" | "clients" | "projects" | "my-tasks" | "ask-jerin" | "team" | "inbox" | "activity" | "settings";

export const JERIN_SIDEBAR_ICON_SIZE = 30;

// Equal slots, not equal geometric sizes: open and wide silhouettes need
// a little more room than the visually dense overview and project glyphs.
const sidebarArtwork: Readonly<Record<JerinNavIconName, number>> = {
  overview: 22, clients: 25, projects: 23, "my-tasks": 25,
  "ask-jerin": 24, team: 25, inbox: 24, activity: 25, settings: 24,
};

const iconsByRoute: Readonly<Record<string, JerinNavIconName>> = {
  "/": "overview",
  "/clients": "clients",
  "/projects": "projects",
  "/tasks": "my-tasks",
  "/ask-jerin": "ask-jerin",
  "/team": "team",
  "/inbox": "inbox",
  "/activity": "activity",
  "/settings": "settings",
  "/client": "overview",
  "/client/projects": "projects",
  "/client/activity": "activity",
};

export function JerinNavIcon({ name, size = 23, className, tone = "tile" }: {
  name: JerinNavIconName;
  size?: number;
  className?: string;
  tone?: "tile" | "light" | "sidebar";
}) {
  const artworkSize = tone === "sidebar" ? size * sidebarArtwork[name] / JERIN_SIDEBAR_ICON_SIZE : tone === "tile" ? (size * 17 / 23) : size;
  return (
    <span aria-hidden="true" className={cn("inline-flex shrink-0 items-center justify-center overflow-hidden", className)}
      data-brand-icon={name}
      data-icon-presentation={tone}
      style={{ width: size, height: size, borderRadius: tone === "tile" ? size * 5.2 / 23 : 0, backgroundColor: tone === "tile" ? "var(--jerin-forest)" : "transparent" }}>
      <img alt="" src={`/jenri/brand-navigation/${tone === "light" ? "light-" : ""}${name}.svg${["team", "inbox", "activity"].includes(name) ? "?v=collaboration-2" : ""}`}
        width={artworkSize} height={artworkSize} className="block shrink-0" />
    </span>
  );
}

/** Only replace routes that have approved artwork; keep the existing utility/portal icons otherwise. */
export function JerinRouteIcon({ route, fallback: Fallback, size = 23, className, sidebar = false }: {
  route: string;
  fallback: LucideIcon;
  sidebar?: boolean;
  size?: number;
  className?: string;
}) {
  const name = iconsByRoute[route];
  if (name) return <JerinNavIcon name={name} size={size} className={className} tone={sidebar ? "sidebar" : "tile"} />;
  // Icon-only utility/portal routes share the same slot and optical weight.
  if (sidebar) return <span aria-hidden="true" className={cn("inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }}>
    <Fallback size={size * 22 / JERIN_SIDEBAR_ICON_SIZE} strokeWidth={1.8} />
  </span>;
  return <Fallback size={size} className={cn("shrink-0", className)} aria-hidden="true" />;
}
