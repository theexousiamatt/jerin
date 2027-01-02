import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { JERIN_SIDEBAR_ICON_SIZE } from "@/components/brand/JerinNavIcon";

export const sidebarLinkClass = (active: boolean, collapsed: boolean) =>
  cn(
    "flex min-h-11 items-center rounded-md px-2.5 py-1.5 text-[15px] leading-5 font-medium transition-colors",
    collapsed && "justify-center px-1.5",
    "text-white/80 hover:bg-white/[0.06] hover:text-white",
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#15C887]",
    active && "bg-white/[0.10] text-white font-semibold hover:bg-white/[0.12]",
  );

export const sidebarHeadingClass = "mb-1 px-2.5 text-[11px] leading-4 font-medium tracking-[.02em] text-white/50";

export function SidebarCollapseButton({ collapsed, toggle }: { collapsed: boolean; toggle: () => void }) {
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <button
      type="button"
      onClick={toggle}
      title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      className={cn(sidebarLinkClass(false, collapsed), "mt-1 hidden text-white/60 hover:text-white lg:flex")}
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
