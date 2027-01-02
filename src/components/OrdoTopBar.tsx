import { useState } from "react";
import { Menu, ChevronRight } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { OrdoLogo } from "@/components/brand";
import { OrdoSidebar } from "@/components/OrdoSidebar";
import { WorkspaceSearch } from "@/components/client/WorkspaceSearch";
import { NotificationButton } from "@/components/client/NotificationButton";
import { useWorkspace } from "@/hooks/useWorkspace";
import { cn } from "@/lib/utils";
import { UserProfileMenu } from "@/components/client/UserProfileMenu";

export function OrdoTopBar({ dashboard = false }: { dashboard?: boolean }) {
  const { currentWorkspace } = useWorkspace();
  const [open, setOpen] = useState(false);

  return (
    <header className={cn("flex flex-col gap-4", dashboard && "jerin-dashboard-topbar mx-auto w-full max-w-[1440px] border-b border-border pb-3")}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {/* Mobile drawer trigger */}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              aria-label="Open navigation"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-card text-muted-foreground shadow-panel lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </SheetTrigger>
            <SheetContent side="left" className="client-os jerin-navigation-sheet w-[280px] border-none p-0" overlayClassName="bg-[#0B251D]/80">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <OrdoSidebar onNavigate={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
          {!dashboard && <OrdoLogo className="h-7 shrink-0 lg:hidden" />}
          {dashboard && <div className="hidden min-w-0 items-center gap-2 text-sm md:flex">
            <span className="max-w-[104px] truncate text-muted-foreground xl:max-w-[180px]" title={currentWorkspace?.name}>{currentWorkspace?.name ?? "Workspace"}</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true"/>
            <span className="font-medium">Dashboard</span>
          </div>}
        </div>

        <div className={cn("flex min-w-0 items-center gap-3 sm:gap-4", dashboard && "gap-2 sm:gap-2")}>
          <div className="hidden md:block">
            <WorkspaceSearch />
          </div>
          <NotificationButton />
          <UserProfileMenu settingsPath="/settings" />
        </div>
      </div>

      {/* Mobile search */}
      <div className="md:hidden">
        <WorkspaceSearch />
      </div>
    </header>
  );
}
