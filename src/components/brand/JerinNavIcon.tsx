import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

/** The nine editable Figma icon masters on the Jerin brand presentation (28:534). */
export type JerinNavIconName = "overview" | "clients" | "projects" | "my-tasks" | "ask-jerin" | "team" | "inbox" | "activity" | "settings";

export const JERIN_SIDEBAR_ICON_SIZE = 30;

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
  tone?: "tile" | "light";
}) {
  const artworkSize = tone === "tile" ? (size * 17 / 23) : size;
  return (
    <span aria-hidden="true" className={cn("inline-flex shrink-0 items-center justify-center overflow-hidden", className)}
      data-brand-icon={name}
      style={{ width: size, height: size, borderRadius: tone === "tile" ? size * 5.2 / 23 : 0, backgroundColor: tone === "tile" ? "var(--jerin-forest)" : "transparent" }}>
      <img alt="" src={`/jenri/brand-navigation/${tone === "light" ? "light-" : ""}${name}.svg`}
        width={artworkSize} height={artworkSize} className="block shrink-0" />
    </span>
  );
}

/** Only replace routes that have approved artwork; keep the existing utility/portal icons otherwise. */
export function JerinRouteIcon({ route, fallback: Fallback, size = 23, className }: {
  route: string;
  fallback: LucideIcon;
  size?: number;
  className?: string;
}) {
  const name = iconsByRoute[route];
  return name ? <JerinNavIcon name={name} size={size} className={className} /> :
    <Fallback size={size} className={cn("shrink-0", className)} aria-hidden="true" />;
}
