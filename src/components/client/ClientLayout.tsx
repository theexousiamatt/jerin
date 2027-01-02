import { InvitationInbox } from "@/components/auth/InvitationInbox";
import { useWorkspace } from "@/hooks/useWorkspace";
import { WorkspaceRecovery } from "@/components/states/WorkspaceRecovery";
import { Outlet, Navigate, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { ClientSidebar } from "./ClientSidebar";
import { MobileNav } from "@/components/MobileNav";
import { SidebarCollapseProvider, useSidebarCollapse } from "@/components/sidebar-collapse";

function ClientShell() {
  const { collapsed } = useSidebarCollapse();
  return (
    <div className="client-os min-h-screen bg-background">
      {/* Fixed structural sidebar */}
      <aside
        className={cn(
          "jerin-shell-sidebar fixed inset-y-0 left-0 z-30 hidden transition-[width] duration-150 ease-in-out lg:block",
          collapsed ? "w-[var(--jerin-rail-width)]" : "w-[var(--jerin-sidebar-width)]",
        )}
      >
        <ClientSidebar collapsed={collapsed} />
      </aside>

      <div className={cn("flex min-h-screen flex-col transition-[margin] duration-150 ease-in-out", collapsed ? "lg:ml-[var(--jerin-rail-width)]" : "lg:ml-[var(--jerin-sidebar-width)]")}>
        <main className="flex min-w-0 flex-1 flex-col gap-6 p-4 sm:gap-8 sm:p-8">
          <Outlet />
        </main>
        <div
          aria-hidden="true"
          className="mobile-nav-clearance shrink-0 lg:hidden"
            style={{ height: "calc(80px + env(safe-area-inset-bottom, 0px))" }}
        />
        <MobileNav audience="client" />
      </div>
    </div>
  );
}

export function ClientLayout() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const { loading: workspaceLoading, resolved, error, workspaces, role } = useWorkspace();

  if (loading || (user && workspaceLoading)) {
    return (
      <div className="client-os flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace state={{ from: location }} />;

  if (error || !resolved) return <WorkspaceRecovery />;
  if (!workspaces.length) return <InvitationInbox />;

  if (role !== "client") return <Navigate to="/" replace />;

  return (
    <SidebarCollapseProvider>
      <ClientShell />
    </SidebarCollapseProvider>
  );
}
