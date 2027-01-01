import { format } from "date-fns";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Activity, ArrowRight, CheckCircle2, CheckSquare2,
  Clock3, FolderKanban, RefreshCw, AlertCircle, Inbox,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/states/ErrorState";
import { useStudioDashboard } from "@/hooks/useStudioDashboard";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useAuth } from "@/hooks/useAuth";
import { useWorkTasks } from "@/hooks/useWorkTasks";
import { filterWorkTasks } from "@/lib/myTasks";
import { activityDescription, buildStudioOverview } from "@/lib/studioDashboard";
import type { StudioDeadline } from "@/lib/studioDashboard";
import { dateShort, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ClientRelationshipOverview } from "@/components/clients/ClientRelationshipOverview";
import { ChangesRequested, JerinHomeHeader, ProjectCarousel } from "@/components/jenri/JerinHomeMobile";
import { DashboardPanel, DashboardLink, DashboardEmpty, dashboardSurface } from "@/components/dashboard/DashboardPanel";

function StatCard({ label, value, icon: Icon, hint, href, urgent = false }: {
  label: string; value: number | null; icon: LucideIcon; hint: string; href: string; urgent?: boolean;
}) {
  const className = "group block min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const card = <Card className={cn(dashboardSurface, "flex h-full min-w-0 flex-col gap-2.5 p-3.5 transition-colors group-hover:border-primary/40 sm:p-4")}>
    <div className="flex min-w-0 items-start gap-2">
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0 text-muted-foreground", urgent && (value ?? 0) > 0 && "text-destructive")} strokeWidth={1.7} aria-hidden="true" />
      <span className="min-w-0 text-xs font-medium leading-5 text-muted-foreground sm:text-sm">{label}</span>
    </div>
    <p className="break-words text-[30px] font-semibold leading-none tracking-tight tabular-nums sm:text-[32px]">{value ?? "—"}</p>
    <p className="mt-auto text-xs leading-relaxed text-muted-foreground">{hint}</p>
  </Card>;
  return href.startsWith("#") ? <a href={href} className={className}>{card}</a> : <Link to={href} className={className}>{card}</Link>;
}

function DashboardRow({ title, detail, right, to, indicator }: {
  title: string; detail: string; right?: string; to: string; indicator?: "urgent";
}) {
  return <Link to={to} className="group flex min-w-0 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5">
    <div className="min-w-0 flex-1">
      <p className="break-words text-sm font-medium leading-5 group-hover:text-primary">{title}</p>
      <p className="mt-0.5 break-words text-xs leading-relaxed text-muted-foreground">{detail}</p>
    </div>
    {right && <span className={cn("max-w-[36%] shrink-0 text-right text-xs leading-4 tabular-nums text-muted-foreground", indicator === "urgent" && "font-medium text-destructive")}>{right}</span>}
    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-primary" strokeWidth={1.7} aria-hidden="true"/>
  </Link>;
}

function DeadlineList({ items }: {items: StudioDeadline[]}) {
  if (!items.length) return <DashboardEmpty icon={CheckCircle2} title="No deadlines in the next 14 days" detail="Upcoming project, task and milestone dates will appear here." />;
  return <div className="divide-y divide-border">
    {items.slice(0, 7).map(item => <DashboardRow key={item.kind + item.id} title={item.title}
      detail={item.project_name + " · " + (item.kind === "task" ? "Task" : item.kind === "project" ? "Project" : "Milestone")}
      right={item.days_until === 0 ? "Today" : item.days_until === 1 ? "Tomorrow" : dateShort(item.due_date)}
      to={item.kind === "task" ? "/projects/" + item.project_id + "?task=" + item.id
        : "/projects/" + item.project_id + (item.kind === "milestone" ? "?tab=milestones" : "")}/>)}
  </div>;
}

function Subsection({ id, title, count, children, urgent }: {
  id?: string; title: string; count: number; children: React.ReactNode; urgent?: boolean;
}) {
  return <div id={id} className="scroll-mt-6">
    <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-3 sm:px-5">
      <h3 className="text-sm font-medium">{title}</h3>
      <span className={cn("text-xs font-medium tabular-nums text-muted-foreground", urgent && count > 0 && "text-destructive")}>{count}</span>
    </div>
    {children}
  </div>;
}

export default function Dashboard() {
  const { currentWorkspace } = useWorkspace();
  const { user } = useAuth();
  const { data: taskData } = useWorkTasks();
  const { data, isLoading, isError, refetch, isFetching } = useStudioDashboard();
  const today = format(new Date(), "yyyy-MM-dd");
  const now = useMemo(() => new Date(today + "T00:00:00"), [today]);
  const overview = useMemo(() => data ? buildStudioOverview(data, now) : null, [data, now]);
  const assignedCount = taskData ? filterWorkTasks(taskData.tasks, taskData.assignees, user?.id, "open", true, now).length : null;
  const overduePath = `/tasks?view=overdue&assignee=all&from=${today}`;

  return <div className="jerin-dashboard mx-auto flex w-full max-w-[1440px] min-w-0 flex-col gap-5 pb-6">
    <JerinHomeHeader />
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="mb-1 break-words text-xs font-medium text-muted-foreground md:hidden">{currentWorkspace?.name ?? "Workspace"}</p>
        <h1 className="text-[26px] font-semibold leading-8 tracking-tight">Overview</h1>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Your clients, projects and next steps in one place.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="sm" className="h-9 rounded-lg bg-card shadow-none"><Link to="/inbox"><Inbox className="mr-2 h-4 w-4" strokeWidth={1.7}/>Inbox</Link></Button>
        <Button asChild size="sm" className="h-9 rounded-lg shadow-none"><Link to="/tasks"><CheckSquare2 className="mr-2 h-4 w-4" strokeWidth={1.7}/>My tasks</Link></Button>
        <Button variant="outline" size="icon" className="h-9 w-9 rounded-lg bg-card shadow-none" aria-label="Refresh dashboard" onClick={() => void refetch()} disabled={isFetching}><RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} strokeWidth={1.7} aria-hidden="true"/></Button>
      </div>
    </header>
    {isLoading ? <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4" aria-label="Loading workspace totals">
        {Array.from({length:4},(_,i)=><Skeleton key={i} className="h-[112px] rounded-xl"/>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-52 rounded-xl"/><Skeleton className="h-52 rounded-xl"/></div>
    </> : isError || !overview ? <ErrorState onRetry={() => void refetch()}/> : <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4" aria-label="Workspace totals">
        <StatCard label="Active projects" value={overview.activeProjects.length} icon={FolderKanban} hint="Currently in progress" href="/projects?view=active"/>
        <StatCard label="Assigned tasks" value={assignedCount} icon={CheckSquare2} hint="Open tasks assigned to you" href="/tasks?view=open&assignee=me"/>
        <StatCard label="Overdue tasks" value={overview.overdueTasks.length} icon={AlertCircle} hint="Past their due dates" href={overduePath} urgent/>
        <StatCard label="Pending approvals" value={overview.pendingApprovals.length} icon={Clock3} hint="Submitted for client review" href="#pending-approvals"/>
      </div>
      <div className="grid items-stretch gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <DashboardPanel id="attention" title="Needs attention" subtitle="Outstanding tasks and client decisions">
          <div className="divide-y divide-border">
            <Subsection title="Overdue tasks" count={overview.overdueTasks.length} urgent>
              {overview.overdueTasks.length ? <div className="divide-y divide-border/70">
                {overview.overdueTasks.slice(0,5).map(task=><DashboardRow key={task.id} title={task.title} detail={task.project_name} right={dateShort(task.due_date)} to={"/projects/"+task.project_id+"?task="+task.id} indicator="urgent"/>)}
                {overview.overdueTasks.length>5 && <div className="px-4 py-2 sm:px-5"><DashboardLink to={overduePath}>View all overdue tasks</DashboardLink></div>}
              </div> : <p className="px-4 pb-3 text-xs leading-relaxed text-muted-foreground sm:px-5">No overdue tasks. You're all caught up.</p>}
            </Subsection>
            <Subsection id="pending-approvals" title="Awaiting client approval" count={overview.pendingApprovals.length}>
              {overview.pendingApprovals.length ? <div className="divide-y divide-border/70">
                {overview.pendingApprovals.map(item=><DashboardRow key={item.id} title={item.title} detail={overview.projectName(item.project_id)} right="In review" to={"/projects/"+item.project_id+"?tab=deliverables"}/>)}
              </div> : <p className="px-4 pb-3 text-xs leading-relaxed text-muted-foreground sm:px-5">Nothing is currently awaiting approval.</p>}
            </Subsection>
            <ChangesRequested overview={overview}/>
          </div>
        </DashboardPanel>
        <DashboardPanel id="deadlines" title="Upcoming deadlines" subtitle="Today through the next 14 days">
          <DeadlineList items={overview.upcoming}/>
        </DashboardPanel>
      </div>
      <DashboardPanel id="active-projects" title="Active projects" subtitle="Progress is based on completed tasks, not board stages" action={<><span className="hidden lg:inline"><DashboardLink to="/projects">All projects</DashboardLink></span><span className="lg:hidden"><DashboardLink to="/projects?view=active">See all</DashboardLink></span></>}>
        <div className="lg:hidden">
          <ProjectCarousel overview={overview}/>
        </div>
        <div className="hidden lg:block">
          {overview.featuredProjects.length ? <div className="grid gap-3 p-4 xl:grid-cols-2 2xl:grid-cols-3 sm:p-5">
            {overview.featuredProjects.slice(0,6).map(project=>{
              const progress=overview.projectProgress(project.id);
              return <Link key={project.id} to={"/projects/"+project.id} className="group block min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Card className="flex h-full min-w-0 flex-col gap-3 rounded-lg p-4 shadow-none transition-colors group-hover:border-primary/40">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="min-w-0 flex-1 break-words text-sm font-semibold leading-5">{project.name}</h3>
                    <span className={cn("rounded-md px-2 py-1 text-[11px] font-medium",project.health==="blocked"?"bg-red-50 text-red-800":project.health==="at_risk"?"bg-amber-50 text-amber-900":"bg-muted text-muted-foreground")}>{project.health==="blocked"?"Blocked":project.health==="at_risk"?"At risk":"On track"}</span>
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2 text-xs"><span className="text-muted-foreground">{progress.total?progress.completed+"/"+progress.total+" tasks":"No tasks yet"}</span><span className="font-medium tabular-nums">{progress.percent}%</span></div>
                  <Progress aria-label={project.name+" progress"} value={progress.percent} className="h-1.5"/>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>{project.due_date?"Due "+dateShort(project.due_date):"No due date"}</span><ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true"/></div>
                </Card>
              </Link>;
            })}
          </div> : <DashboardEmpty icon={FolderKanban} title="No active projects" detail="Projects marked active will appear here." action={<DashboardLink to="/projects">View projects</DashboardLink>}/>}
        </div>
      </DashboardPanel>
    </>}
    <ClientRelationshipOverview/>
    {!isLoading && !isError && overview && <DashboardPanel id="activity" title="Recent activity" subtitle="The latest updates across visible projects">
      {overview.recentActivity.length ? <div className="divide-y divide-border">
        {overview.recentActivity.map(item=><DashboardRow key={item.id} title={activityDescription(item)} detail={overview.projectName(item.project_id)} right={timeAgo(item.created_at)} to={"/projects/"+item.project_id+"?tab=activity"}/>)}
      </div> : <DashboardEmpty icon={Activity} title="No project activity yet" detail="Updates will appear as your team works on projects."/>}
    </DashboardPanel>}
  </div>;
}
