import type { ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { OrdoLogo } from "@/components/brand";
import { cn } from "@/lib/utils";

/** Shared public auth composition; the caller retains every route, state and submit handler. */
export function JerinAuthShell({ children, kind = "status", showVisual = true }: {
  children: ReactNode;
  kind?: "sign-in" | "sign-up" | "status";
  showVisual?: boolean;
}) {
  const navigate = useNavigate();
  const goBack = () => window.history.length > 1 ? navigate(-1) : navigate("/auth");
  return (
    <div className={cn("jerin-auth-shell", "jerin-auth-" + kind)} data-auth-kind={kind}>
      <div className="jerin-auth-backdrop" aria-hidden="true">
        <OrdoLogo tone="dark" className="jerin-auth-backdrop-logo" title="" />
        <span/><span/><span/>
      </div>
      <div className={cn("jerin-auth-card", !showVisual && "jerin-auth-card-compact")}>
        <button className="jerin-auth-mobile-back" type="button" onClick={goBack} aria-label="Go back"><ArrowLeft size={18}/></button>
        <main className="jerin-auth-content">
          <OrdoLogo tone="dark" className="jerin-auth-lockup"/>
          {children}
        </main>
        {showVisual && <aside className="jerin-auth-visual" aria-label="Work, in motion">
          <img src="/jenri/dark/auth-photo.jpg?v=dark-first" className="jerin-auth-portrait" alt="" />
          <div className="jerin-auth-caption"><strong>Work, in motion.</strong><p>Plan, organise, and get work done together.</p></div>
          <button className="jerin-auth-close" type="button" onClick={goBack} aria-label="Go back"><X size={17}/></button>
        </aside>}
      </div>
    </div>
  );
}
