import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useWorkspace } from "@/hooks/useWorkspace";
import { cn } from "@/lib/utils";

export function WorkspaceSwitcher({ collapsed = false }: { collapsed?: boolean }) {
  const { workspaces, currentWorkspace, selectWorkspace } = useWorkspace();
  const navigate = useNavigate();

  if (!currentWorkspace) return null;

  const initial = currentWorkspace.name.charAt(0).toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn("flex min-h-11 w-full items-center gap-2.5 rounded-lg bg-white/[0.045] px-2.5 py-1.5 text-left transition-colors hover:bg-white/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#15C887]", collapsed && "justify-center px-1.5")}
        aria-label="Switch workspace"
      >
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/[0.10] text-[13px] font-semibold text-white">
          {initial}
        </div>
        {!collapsed && (
          <>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-[14px] leading-[18px] font-medium text-white">{currentWorkspace.name}</div>
              <div className="truncate text-[11px] leading-[14px] capitalize text-white/55">
                {currentWorkspace.role}
              </div>
            </div>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-white/50" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        {workspaces.map((w) => (
          <DropdownMenuItem
            key={w.id}
            onClick={() => { selectWorkspace(w.id); navigate(w.role === "client" ? "/client" : "/"); }}
            className="gap-2"
          >
            <div className="flex h-6 w-6 items-center justify-center rounded bg-muted text-xs font-medium">
              {w.name.charAt(0).toUpperCase()}
            </div>
            <span className="flex-1 truncate">{w.name}</span>
            <Check
              className={cn(
                "h-4 w-4",
                w.id === currentWorkspace.id ? "opacity-100" : "opacity-0",
              )}
            />
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate("/onboarding?create=1")} className="gap-2">
          <Plus className="h-4 w-4" />
          New workspace
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
