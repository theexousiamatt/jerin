import { JerinRouteIcon, JERIN_SIDEBAR_ICON_SIZE } from "@/components/brand/JerinNavIcon";
import { WorkspaceSwitcher } from "@/components/WorkspaceSwitcher";
import { NavLink, useLocation } from "react-router-dom";
import { sidebarLinkClass, SidebarCollapseButton } from "@/components/SidebarChrome";
import { cn } from "@/lib/utils";
import { clientNavItems } from "./clientNav";
import { useActionItems } from "@/hooks/useClientDashboard";
import { useSidebarCollapse } from "@/components/sidebar-collapse";
import { SidebarTooltip } from "@/components/SidebarTooltip";
import { OrdoLogo, OrdoIcon } from "@/components/brand";

interface ClientSidebarProps {
  onNavigate?: () => void;
  /** Render the compact icon-only rail. Mobile drawer always passes false. */
  collapsed?: boolean;
}

export function ClientSidebar({ onNavigate, collapsed = false }: ClientSidebarProps) {
  const { pathname } = useLocation();
  const { data: actions } = useActionItems();
  const { toggle } = useSidebarCollapse();
  const approvalsCount = actions?.length ?? 0;

  const isActive = (url: string, end?: boolean) =>
    end ? pathname === url : pathname === url || pathname.startsWith(url + "/");

  const linkClass = (active: boolean) => sidebarLinkClass(active, collapsed);

  return (
    <nav
      aria-label="Client navigation"
      className={cn("flex h-full flex-col overflow-y-auto bg-[hsl(var(--sidebar-brand))] py-4", collapsed ? "px-2" : "px-2")}
    >
      {/* Header / logo */}
      <div className={cn("flex shrink-0 items-center pb-4", collapsed ? "justify-center px-0" : "gap-3 px-2")}>
        {collapsed ? (
          <OrdoIcon tone="dark" className="h-7 w-7" title="Jerin" />
        ) : (
          <OrdoLogo tone="dark" className="h-[34px] animate-fade-in" />
        )}
      </div>

      <div className="mb-3 shrink-0"><WorkspaceSwitcher collapsed={collapsed} /></div>
      {/* Nav items */}
      <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto py-1">
        {clientNavItems.map((item) => {
          const active = isActive(item.url, item.end);
          const badge = item.badgeKey === "approvals" && approvalsCount > 0 ? approvalsCount : null;
          return (
            <li key={item.title}>
              <SidebarTooltip label={item.title} enabled={collapsed}>
                <NavLink
                  to={item.url}
                  end={item.end}
                  onClick={onNavigate}
                  aria-label={collapsed ? item.title : undefined}
                  className={cn(linkClass(active), "relative")}
                >
                  <JerinRouteIcon route={item.url} fallback={item.icon} size={JERIN_SIDEBAR_ICON_SIZE} sidebar className={cn(!collapsed && "mr-2")} />
                  {!collapsed && <span className="whitespace-nowrap">{item.title}</span>}
                  {badge !== null &&
                    (collapsed ? (
                      <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-white" aria-hidden="true" />
                    ) : (
                      <span className="ml-auto rounded-pill bg-white/15 px-2 py-0.5 text-xs font-semibold text-white">
                        {badge}
                      </span>
                    ))}
                </NavLink>
              </SidebarTooltip>
            </li>
          );
        })}
      </ul>

      {/* Collapse / expand control (desktop only) */}
      <SidebarCollapseButton collapsed={collapsed} toggle={toggle} />
    </nav>
  );
}
