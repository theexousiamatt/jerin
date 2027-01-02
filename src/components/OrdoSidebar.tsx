import { JerinRouteIcon, JERIN_SIDEBAR_ICON_SIZE } from "@/components/brand/JerinNavIcon";
import { NavLink, useLocation } from "react-router-dom";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { navForRole, type NavItem } from "@/components/navigation";
import { WorkspaceSwitcher } from "@/components/WorkspaceSwitcher";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useSidebarCollapse } from "@/components/sidebar-collapse";
import { SidebarTooltip } from "@/components/SidebarTooltip";
import { OrdoLogo, OrdoIcon } from "@/components/brand";

interface OrdoSidebarProps {
  onNavigate?: () => void;
  /** Render the compact icon-only rail. Mobile drawer always passes false. */
  collapsed?: boolean;
}

export function OrdoSidebar({ onNavigate, collapsed = false }: OrdoSidebarProps) {
  const { pathname } = useLocation();
  const { role } = useWorkspace();
  const { toggle } = useSidebarCollapse();
  const items = navForRole(role);

  const settingsItem = items.find((i) => i.url === "/settings");
  const groups = [
    { label: "Workspace", urls: ["/", "/clients", "/projects", "/tasks"] },
    { label: "Tools", urls: ["/ask-jerin"] },
    { label: "Collaboration", urls: ["/team", "/inbox", "/activity"] },
  ].map(group => ({...group, items: group.urls.flatMap(url => items.filter(item => item.url === url))})).filter(group => group.items.length);
  const remaining = items.filter(item => item.url !== "/settings" && !groups.some(group => group.items.includes(item)));
  if (remaining.length) groups.push({label:"More",urls:remaining.map(item=>item.url),items:remaining});

  const isActive = (url: string, end?: boolean) =>
    end ? pathname === url : pathname === url || pathname.startsWith(url + "/");

  const linkClass = (active: boolean) =>
    cn(
      "flex min-h-12 items-center rounded-md py-1.5 text-[15px] font-medium transition-colors",
      collapsed ? "justify-center px-2" : "px-3",
      "text-white/75 hover:bg-white/[0.08] hover:text-white",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30",
      active && "bg-white/[0.14] text-white hover:text-white font-semibold",
    );

  const renderItem = (item: NavItem) => {
    const active = isActive(item.url, item.end);
    return (
      <li key={item.title}>
        <SidebarTooltip label={item.title} enabled={collapsed}>
          <NavLink
            to={item.url}
            end={item.end}
            onClick={onNavigate}
            aria-label={collapsed ? item.title : undefined}
            className={linkClass(active)}
          >
            <JerinRouteIcon route={item.url} fallback={item.icon} size={JERIN_SIDEBAR_ICON_SIZE} className={cn(!collapsed && "mr-2.5")} />
            {!collapsed && <span className="whitespace-nowrap">{item.title}</span>}
          </NavLink>
        </SidebarTooltip>
      </li>
    );
  };

  return (
    <nav
      aria-label="Workspace navigation"
      className={cn("flex h-full flex-col overflow-y-auto bg-[hsl(var(--sidebar-brand))] py-5", collapsed ? "px-2" : "px-4")}
    >
      {/* Header / logo */}
      <div className={cn("flex items-center pb-4", collapsed ? "justify-center px-2" : "gap-3 px-2")}>
        {collapsed ? (
          <OrdoIcon tone="dark" className="h-7 w-7" title="Jerin" />
        ) : (
          <OrdoLogo tone="dark" className="h-7" />
        )}
      </div>

      {/* Workspace switcher */}
      <div className={cn("mb-2 rounded-small bg-white/[0.06]", collapsed ? "p-0.5" : "p-1")}>
        <WorkspaceSwitcher collapsed={collapsed} />
      </div>

      {/* Nav items */}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto py-2">
        {groups.map(group => <div key={group.label}>
          {!collapsed && <p className="mb-1.5 px-3 text-[11px] font-medium text-white/65">{group.label}</p>}
          <ul aria-label={group.label} className="flex flex-col gap-0.5">{group.items.map(renderItem)}</ul>
        </div>)}
      </div>

      {/* Settings */}
      {settingsItem && (
        <div className="mt-4 border-t border-white/10 pt-4">
          <SidebarTooltip label={settingsItem.title} enabled={collapsed}>
            <NavLink
              to={settingsItem.url}
              onClick={onNavigate}
              aria-label={collapsed ? settingsItem.title : undefined}
              className={linkClass(isActive(settingsItem.url, settingsItem.end))}
            >
              <JerinRouteIcon route={settingsItem.url} fallback={settingsItem.icon} size={JERIN_SIDEBAR_ICON_SIZE} className={cn(!collapsed && "mr-2.5")} />
              {!collapsed && <span className="whitespace-nowrap">{settingsItem.title}</span>}
            </NavLink>
          </SidebarTooltip>
        </div>
      )}

      {/* Collapse / expand control (desktop only) */}
      <button
        type="button"
        onClick={toggle}
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className={cn(
          "mt-3 hidden items-center rounded-small py-2.5 text-[15px] font-medium text-white/65 transition-colors hover:bg-white/[0.08] hover:text-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 lg:flex",
          collapsed ? "justify-center px-2" : "px-3",
        )}
      >
        {collapsed ? (
          <PanelLeftOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
        ) : (
          <>
            <PanelLeftClose className="mr-3 h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">Collapse</span>
          </>
        )}
      </button>
    </nav>
  );
}
