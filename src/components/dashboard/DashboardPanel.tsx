import { Link } from "react-router-dom";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function DashboardPanel({ id, title, action, children, className }: {
  id: string; title: string; action?: ReactNode;
  children: ReactNode; className?: string;
}) {
  return (
    <section id={id} aria-labelledby={id + "-heading"} className={cn("min-w-0", className)}>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 border-b border-border pb-2">
        <h2 id={id + "-heading"} className="text-xl font-semibold leading-7 tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function DashboardLink({ to, children }: {to: string; children: ReactNode}) {
  return <Link to={to} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md px-1 py-2 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
    {children}<ArrowRight className="h-3.5 w-3.5" aria-hidden="true"/>
  </Link>;
}

export function DashboardEmpty({ icon: Icon, title, action }: {
  icon: LucideIcon; title: string; action?: ReactNode;
}) {
  return <div className="flex min-w-0 items-start gap-3 py-5">
    <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-muted-foreground" strokeWidth={1.7} aria-hidden="true" />
    <div className="min-w-0 flex-1">
      <p className="text-sm font-medium leading-5">{title}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  </div>;
}
