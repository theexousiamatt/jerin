import { format, parseISO } from "date-fns";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FolderKanban, Menu } from "lucide-react";
import { UserProfileMenu } from "@/components/client/UserProfileMenu";
import { OrdoLogo } from "@/components/brand";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { OrdoSidebar } from "@/components/OrdoSidebar";
import { NotificationButton } from "@/components/client/NotificationButton";
import { MemberAvatars } from "@/components/projects/MemberAvatars";
import { useAuth } from "@/hooks/useAuth";
import { useProjects } from "@/hooks/useProjects";
import { useProjectPermissions } from "@/hooks/useProjectPermissions";
import { projectCover, projectCoverUrl } from "@/lib/projectCovers";
import { buildStudioOverview } from "@/lib/studioDashboard";
import "@/styles/jenri-home.css";

type Overview = ReturnType<typeof buildStudioOverview>;
export function ChangesRequested({ overview }: { overview: Overview | null }) {
  const revisions = overview?.changesRequested.length;
  return <Dialog>
    <DialogTrigger asChild>
      <button type="button" className="flex w-full min-w-0 items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5">
        <span className="min-w-0">
          <strong className="block text-sm font-medium">Changes requested</strong>
          <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{revisions === undefined ? "Client feedback unavailable" : revisions ? `${revisions} ${revisions === 1 ? "deliverable needs" : "deliverables need"} revisions.` : "No deliverables need revisions."}</span>
        </span>
        <span className="shrink-0 text-xs font-medium text-muted-foreground">{revisions ?? "—"} <span aria-hidden="true">›</span></span>
      </button>
    </DialogTrigger>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <DialogTitle>Changes requested</DialogTitle>
      <DialogDescription>Deliverables that clients have sent back for revision.</DialogDescription>
      {overview?.changesRequested.length ? <ul className="divide-y divide-border">
        {overview.changesRequested.map(item => <li key={item.id}>
          <Link className="block rounded-lg px-3 py-3 hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
            to={`/projects/${item.project_id}?tab=deliverables&deliverable=${item.id}`}>
            <strong className="block break-words text-sm">{item.title}</strong>
            <span className="text-sm text-muted-foreground">{overview.projectName(item.project_id)}</span>
          </Link>
        </li>)}
      </ul> : <p role="status" className="text-sm">{overview ? "You’re all caught up." : "Client feedback is currently unavailable."}</p>}
    </DialogContent>
  </Dialog>;
}

export function ProjectCarousel({ overview }: { overview: Overview }) {
  const navigate = useNavigate();
  const { data: memberProjects = [] } = useProjects();
  const { user } = useAuth();
  const workspacePermissions = useProjectPermissions();
  const projects = overview.featuredProjects.slice(0, 8);

  if (!projects.length) return (
    <div className="jhm-project-empty">
      <FolderKanban size={27} strokeWidth={1.5} aria-hidden="true" />
      <h3>No active projects yet</h3>
      <p>Start a project to see its progress here.</p>
      <Button size="sm" className="rounded-lg" type="button" onClick={() => window.dispatchEvent(new Event("jerin:open-create"))}>Create a project</Button>
    </div>
  );

  return <div className="jhm-carousel" role="region" aria-label="Active projects carousel" tabIndex={0}>
    {projects.map((project) => {
      const progress = overview.projectProgress(project.id);
      const membership = memberProjects.find((item) => item.id === project.id);
      const members = membership?.members ?? [];
      const canManage = workspacePermissions.canManage || (!!user && membership?.owner_id === user.id);
      const cover = projectCoverUrl(projectCover(project.id, project.cover_image_key));
      const approvalCount = overview.pendingApprovals.filter((item) => item.project_id === project.id).length;
      return <article className="jhm-project-card" key={project.id}>
        <div className="jhm-card-top">
          <button type="button" className="jhm-card-title-action" onClick={() => navigate("/projects/" + project.id)}>
            <img src={cover} className="jhm-cover" alt="" loading="lazy" />
            <span className="jhm-card-heading">
              <strong>{project.name}</strong>
              <small>{approvalCount > 0 ? approvalCount + " pending approval" + (approvalCount === 1 ? "" : "s") : "No pending approvals"}</small>
            </span>
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="jhm-options" type="button" aria-label={"Actions for " + project.name}>
                <img src="/jenri/home/project-options.svg" alt="" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => navigate("/projects/" + project.id)}>Open project</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate("/projects/" + project.id + "?tab=activity")}>View activity</DropdownMenuItem>
              {canManage && <DropdownMenuItem onSelect={() => navigate("/projects/" + project.id + "?settings=cover")}>Change cover</DropdownMenuItem>}
              <DropdownMenuItem onSelect={() => {
                void navigator.clipboard.writeText(window.location.origin + "/projects/" + project.id)
                  .then(() => toast.success("Project link copied"))
                  .catch(() => toast.error("Couldn't copy the link"));
              }}>Copy link</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="jhm-members">
          {members.length ? <MemberAvatars members={members} max={3} /> :
            <span className="jhm-members-empty">Your project team</span>}
        </div>
        <div className="jhm-progress">
          <div className="jhm-progress-head"><span>Progress</span><strong>{progress.percent}%</strong></div>
          <div className="jhm-track" role="progressbar" aria-label={project.name + " progress"}
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}>
            <span style={{ width: progress.percent + "%" }} />
          </div>
        </div>
        <div className="jhm-card-end">
          <span className="jhm-due">{project.due_date ? "•  Due " + format(parseISO(project.due_date), "MMM d") : "No due date"}</span>
        </div>
      </article>;
    })}
  </div>;
}

export function JerinHomeHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  return <header className="flex items-center justify-between gap-3 md:hidden">
    <div className="flex min-w-0 items-center gap-2">
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetTrigger asChild><button type="button" className="flex h-10 w-9 shrink-0 items-center justify-center rounded-[10px] border border-border bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Open workspace menu">
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button></SheetTrigger>
        <SheetContent side="left" className="client-os jerin-navigation-sheet w-[280px] border-none p-0" overlayClassName="bg-black/70 backdrop-blur-sm">
          <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
          <OrdoSidebar onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Sheet>
      <OrdoLogo tone="dark" className="h-8 shrink-0" />
    </div>
    <div className="flex shrink-0 items-center gap-2">
      <NotificationButton />
      <UserProfileMenu settingsPath="/settings" />
    </div>
  </header>;
}
