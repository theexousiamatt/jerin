import { format, parseISO } from "date-fns";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowUpRight, CheckCircle2, ChevronRight, FolderKanban, Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/states/ErrorState";
import { useStudioDashboard } from "@/hooks/useStudioDashboard";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useAuth } from "@/hooks/useAuth";
import { useWorkTasks } from "@/hooks/useWorkTasks";
import { filterWorkTasks } from "@/lib/myTasks";
import { activityDescription, buildStudioOverview } from "@/lib/studioDashboard";
import type { StudioDeadline } from "@/lib/studioDashboard";
import { projectThumbnailUrl } from "@/lib/projectCovers";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ClientRelationshipOverview } from "@/components/clients/ClientRelationshipOverview";
import { ChangesRequested, JerinHomeHeader, ProjectCarousel } from "@/components/jenri/JerinHomeMobile";
import { DashboardPanel, DashboardLink, DashboardEmpty } from "@/components/dashboard/DashboardPanel";

const totalsGrid = "grid grid-cols-2 gap-x-4 gap-y-1 border-b border-border pb-4 sm:grid-cols-4";
const workGrid = "grid items-start gap-7 md:grid-cols-2 xl:gap-12";

function DashboardLoading() {
  return <div role="status" aria-label="Loading dashboard" className="contents">
    <div className={totalsGrid} aria-label="Loading workspace totals">
      {Array.from({ length: 4 }, (_, index) => <div key={index} className="py-2">
        <Skeleton className="my-1 h-3 w-28 max-w-full" />
        <Skeleton className="mt-2 h-9 w-10" />
      </div>)}
    </div>
    <div className={workGrid}>
      {[0, 1].map(column => <div key={column}>
        <div className="flex h-11 items-center border-b border-border pb-2"><Skeleton className="h-5 w-44" /></div>
        {Array.from({ length: 6 }, (_, index) => <div key={index} className="flex h-16 items-center gap-3 border-b border-border">
          {column === 1 && <Skeleton className="h-11 w-11 rounded-lg"/>}
          <div className="flex-1"><Skeleton className="h-4 w-2/3"/><Skeleton className="mt-2 h-3 w-1/3"/></div>
          <Skeleton className="h-3 w-12"/>
        </div>)}
      </div>)}
    </div>
  </div>;
}

function Total({ label, value, href, urgent = false }: {
  label: string; value: number | null; href: string; urgent?: boolean;
}) {
  const className = "group min-w-0 rounded-lg py-2 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const content = <>
    <span className={cn("flex items-center gap-1 text-xs font-medium leading-5 text-muted-foreground sm:text-sm", urgent && !!value && "text-red-700")}>
      {label}<ArrowUpRight className="h-3.5 w-3.5 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden="true"/>
    </span>
    <span className="block break-words pt-1 text-3xl font-semibold tracking-tight tabular-nums">{value ?? "—"}</span>
  </>;
  return href.startsWith("#") ? <a href={href} className={className}>{content}</a> : <Link to={href} className={className}>{content}</Link>;
}

function DashboardRow({ title, detail, right, to, indicator, date }: {
  title: string; detail: string; right?: string; to: string; indicator?: "urgent"; date?: string;
}) {
  return <Link to={to} className="group flex min-w-0 items-center gap-3 py-2.5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
    {date && <time dateTime={date} className={cn("flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg bg-muted text-xs font-medium", right === "Today" && "bg-secondary text-primary")}>
      <span className="text-[10px] uppercase tracking-wide">{format(parseISO(date), "MMM")}</span>
      <span className="text-lg font-semibold leading-5">{format(parseISO(date), "d")}</span>
    </time>}
    <div className="min-w-0 flex-1">
      <p className="break-words text-sm font-medium leading-5 group-hover:text-primary">{title}</p>
      <p className="mt-0.5 break-words text-xs leading-relaxed text-muted-foreground">{detail}</p>
    </div>
    {right && <span className={cn("max-w-[36%] shrink-0 text-right text-xs leading-4 tabular-nums text-muted-foreground", indicator === "urgent" && "font-medium text-red-700")}>{right}</span>}
    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" strokeWidth={1.7} aria-hidden="true"/>
  </Link>;
}

function DeadlineList({ items }: {items: StudioDeadline[]}) {
  const [expanded, setExpanded] = useState(false);
  if (!items.length) return <DashboardEmpty icon={CheckCircle2} title="No upcoming deadlines" />;
  return <div className="divide-y divide-border">
    {(expanded ? items : items.slice(0, 7)).map(item => <DashboardRow key={item.kind + item.id} title={item.title}
      date={item.due_date} detail={item.kind === "project" ? "Project" : item.project_name + " · " + (item.kind === "task" ? "Task" : "Milestone")}
      right={item.days_until === 0 ? "Today" : item.days_until === 1 ? "Tomorrow" : format(parseISO(item.due_date), "EEE")}
      to={item.kind === "task" ? "/projects/" + item.project_id + "?task=" + item.id
        : "/projects/" + item.project_id + (item.kind === "milestone" ? "?tab=milestones" : "")}/>)}
    {items.length > 7 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
      className="min-h-11 text-sm font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring">
      {expanded ? "Show fewer deadlines" : `View all ${items.length} deadlines`}
    </button>}
  </div>;
}

function Subsection({ id, title, count, children, urgent }: {
  id?: string; title: string; count: number; children: React.ReactNode; urgent?: boolean;
}) {
  return <div id={id} className="scroll-mt-6">
    <div className={cn("flex items-center justify-between gap-3 pt-3", count ? "pb-1" : "pb-3")}>
      <h3 className={cn("text-sm font-semibold text-muted-foreground", urgent && count > 0 && "text-red-700")}>{title}</h3>
      <span className={cn("text-xs font-medium tabular-nums text-muted-foreground", urgent && count > 0 && "text-red-700")}>{count}</span>
    </div>
    {children}
  </div>;
}

export default function Dashboard() {
  const { currentWorkspace } = useWorkspace();
  const { user } = useAuth();
  const { data: taskData, refetch: refreshTasks, isFetching: fetchingTasks } = useWorkTasks();
  const { data, isLoading, isError, refetch, isFetching } = useStudioDashboard();
  const today = format(new Date(), "yyyy-MM-dd");
  const now = useMemo(() => new Date(today + "T00:00:00"), [today]);
  const overview = useMemo(() => data ? buildStudioOverview(data, now) : null, [data, now]);
  const assignedCount = taskData ? filterWorkTasks(taskData.tasks, taskData.assignees, user?.id, "open", true, now).length : null;
  const overduePath = `/tasks?view=overdue&assignee=all&from=${today}`;

  const refreshing = isFetching || fetchingTasks;

  return <div className="jerin-dashboard mx-auto flex w-full max-w-[1440px] min-w-0 flex-col gap-5 pb-6 sm:gap-6">
    <JerinHomeHeader />
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="mb-1 break-words text-xs font-medium text-muted-foreground md:hidden">{currentWorkspace?.name ?? "Workspace"}</p>
        <h1 className="text-2xl font-semibold leading-9 tracking-tight sm:text-3xl">Overview</h1>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button variant="outline" size="icon" className="h-11 w-11 rounded-full bg-card shadow-none"
          aria-label="Refresh dashboard" onClick={() => void Promise.all([refetch(), refreshTasks()])} disabled={refreshing}>
          <RefreshCw className={cn("h-4 w-4", refreshing && "motion-safe:animate-spin")} strokeWidth={1.7} aria-hidden="true"/>
        </Button>
        <Button className="h-11 rounded-full px-3 lg:hidden" aria-label="Create new" aria-haspopup="dialog"
          onClick={() => window.dispatchEvent(new Event("jerin:open-create"))}>
          <Plus aria-hidden="true"/>Create
        </Button>
      </div>
    </header>
    {isLoading ? <DashboardLoading/> : isError || !overview ? <ErrorState onRetry={() => void refetch()}/> : <>
      <div className={totalsGrid} aria-label="Workspace totals">
        <Total label="Active projects" value={overview.activeProjects.length} href="/projects?view=active"/>
        <Total label="My open tasks" value={assignedCount} href="/tasks?view=open&assignee=me"/>
        <Total label="Overdue tasks" value={overview.overdueTasks.length} href={overduePath} urgent/>
        <Total label="Awaiting approval" value={overview.pendingApprovals.length} href="#pending-approvals"/>
      </div>
      <div className={workGrid}>
        <DashboardPanel id="attention" title="Needs attention">
          <div className="divide-y divide-border">
            <Subsection title="Overdue tasks" count={overview.overdueTasks.length} urgent>
              {overview.overdueTasks.length ? <div className="divide-y divide-border/70">
                {overview.overdueTasks.slice(0,5).map(task=><DashboardRow key={task.id} title={task.title} detail={task.project_name} right={format(parseISO(task.due_date), task.due_date.startsWith(today.slice(0, 4)) ? "MMM d" : "MMM d, yyyy")} to={"/projects/"+task.project_id+"?task="+task.id} indicator="urgent"/>)}
                {overview.overdueTasks.length>5 && <div className="py-2"><DashboardLink to={overduePath}>View all overdue tasks</DashboardLink></div>}
              </div> : null}
            </Subsection>
            <Subsection id="pending-approvals" title="Awaiting client approval" count={overview.pendingApprovals.length}>
              {overview.pendingApprovals.length ? <div className="divide-y divide-border/70">
                {overview.pendingApprovals.map(item=><DashboardRow key={item.id} title={item.title} detail={overview.projectName(item.project_id)} to={"/projects/"+item.project_id+"?tab=deliverables&deliverable="+item.id}/>)}
              </div> : null}
            </Subsection>
            <ChangesRequested overview={overview}/>
          </div>
        </DashboardPanel>
        <DashboardPanel id="deadlines" title="Upcoming deadlines" action={<span className="text-xs font-medium text-muted-foreground">Next 14 days</span>}>
          <DeadlineList key={currentWorkspace?.id} items={overview.upcoming}/>
        </DashboardPanel>
      </div>
      <DashboardPanel id="active-projects" title="Active projects" action={<><span className="hidden lg:inline"><DashboardLink to="/projects">All projects</DashboardLink></span><span className="lg:hidden"><DashboardLink to="/projects?view=active">See all</DashboardLink></span></>}>
        <div className="lg:hidden">
          <ProjectCarousel overview={overview}/>
        </div>
        <div className="hidden lg:block">
          {overview.featuredProjects.length ? <div className="divide-y divide-border">
            {overview.featuredProjects.slice(0, 6).map(project => {
              const progress = overview.projectProgress(project.id);
              const blocked = project.health === "blocked";
              const atRisk = project.health === "at_risk";
              return <Link key={project.id} to={"/projects/" + project.id}
                className="group grid grid-cols-[minmax(0,1fr)_7rem_minmax(10rem,1fr)_8rem_1rem] items-center gap-4 py-3 text-sm hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                <h3 className="flex min-w-0 items-center gap-3 font-medium">
                  <img src={projectThumbnailUrl(project.id, project.cover_image_key)} alt="" loading="lazy"
                    width={36} height={36} className="h-9 w-9 shrink-0 rounded-lg bg-muted object-cover"/>
                  <span className="min-w-0 break-words">{project.name}</span>
                </h3>
                <span className={cn("flex items-center gap-2 text-xs font-medium", blocked ? "text-red-700" : atRisk ? "text-amber-800" : "text-emerald-800")}>
                  <span className="h-2 w-2 rounded-full bg-current" />{blocked ? "Blocked" : atRisk ? "At risk" : "On track"}
                </span>
                <span className="flex items-center gap-3 text-xs tabular-nums text-muted-foreground">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary" role="progressbar"
                    aria-label={project.name + " progress"} aria-valuenow={progress.percent}>
                    <span className="block h-full rounded-full bg-primary" style={{ width: progress.percent + "%" }} />
                  </span>
                  <span className="shrink-0">{progress.total ? progress.completed + "/" + progress.total + " tasks" : "No tasks yet"}</span>
                </span>
                <span className="text-right text-xs tabular-nums text-muted-foreground">{project.due_date ? "Due " + format(parseISO(project.due_date), "MMM d, yyyy") : "No due date"}</span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true"/>
              </Link>;
            })}
          </div> : <DashboardEmpty icon={FolderKanban} title="No active projects" action={<DashboardLink to="/projects">View projects</DashboardLink>}/>}
        </div>
      </DashboardPanel>
    </>}
    <ClientRelationshipOverview/>
    {!isLoading && !isError && overview && <DashboardPanel id="activity" title="Recent activity">
      {overview.recentActivity.length ? <div className="divide-y divide-border">
        {overview.recentActivity.map(item=><DashboardRow key={item.id} title={activityDescription(item)} detail={overview.projectName(item.project_id)} right={timeAgo(item.created_at)} to={"/projects/"+item.project_id+"?tab=activity"}/>)}
      </div> : <DashboardEmpty icon={Activity} title="No project activity yet"/>}
    </DashboardPanel>}
  </div>;
}
