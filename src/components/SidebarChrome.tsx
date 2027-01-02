import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { JERIN_SIDEBAR_ICON_SIZE } from "@/components/brand/JerinNavIcon";

export const sidebarLinkClass = (active: boolean, collapsed: boolean) =>
  cn(
    "flex min-h-10 items-center rounded-[10px] px-2 py-1 text-sm leading-5 font-normal transition-colors",
    collapsed && "justify-center px-0",
    "text-muted-foreground hover:bg-accent hover:text-foreground",
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring",
    active && "bg-accent text-foreground font-medium hover:bg-accent",
  );

export const sidebarHeadingClass = "mb-1 px-2.5 text-xs leading-4 font-normal text-muted-foreground";

export function SidebarCollapseButton({ collapsed, toggle }: { collapsed: boolean; toggle: () => void }) {
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <button
      type="button"
      onClick={toggle}
      title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      className={cn(sidebarLinkClass(false, collapsed), "mt-1 hidden text-muted-foreground hover:text-foreground lg:flex")}
    >
      <span
        className={cn("inline-flex shrink-0 items-center justify-center", !collapsed && "mr-2")}
        style={{ width: JERIN_SIDEBAR_ICON_SIZE, height: JERIN_SIDEBAR_ICON_SIZE }}
        aria-hidden="true"
      >
        <Icon size={20} strokeWidth={1.8} />
      </span>
      {!collapsed && <span className="whitespace-nowrap">Collapse</span>}
    </button>
  );
}
