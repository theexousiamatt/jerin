import { Link } from "react-router-dom";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export const dashboardSurface = "rounded-xl border-border/90 shadow-none";

export function DashboardPanel({ id, title, subtitle, action, children, className }: {
  id: string; title: string; subtitle?: string; action?: ReactNode;
  children: ReactNode; className?: string;
}) {
  return (
    <section id={id} aria-labelledby={id + "-heading"} className={cn("min-w-0", className)}>
      <Card className={cn(dashboardSurface, "h-full overflow-hidden")}>
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2 id={id + "-heading"} className="text-[15px] font-semibold leading-5 tracking-tight">{title}</h2>
            {subtitle && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{subtitle}</p>}
          </div>
          {action}
        </div>
        {children}
      </Card>
    </section>
  );
}

export function DashboardLink({ to, children }: {to: string; children: ReactNode}) {
  return <Link to={to} className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-1 py-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
    {children}<ArrowRight className="h-3.5 w-3.5" aria-hidden="true"/>
  </Link>;
}

export function DashboardEmpty({ icon: Icon, title, detail, action }: {
  icon: LucideIcon; title: string; detail?: string; action?: ReactNode;
}) {
  return <div className="flex min-w-0 items-start gap-3 px-4 py-5 sm:px-5">
    <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-muted-foreground" strokeWidth={1.7} aria-hidden="true" />
    <div className="min-w-0 flex-1">
      <p className="text-sm font-medium leading-5">{title}</p>
      {detail && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{detail}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  </div>;
}
