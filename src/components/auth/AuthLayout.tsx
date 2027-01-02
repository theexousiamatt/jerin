import type { ReactNode } from "react";
import { JerinAuthShell } from "./JerinAuthShell";

interface AuthLayoutProps {
  panelTitle: string;
  panelSubtitle: string;
  banner?: ReactNode;
  showPreview?: boolean;
  children: ReactNode;
}

/** All recovery, invitation and account-status screens inherit the same public auth shell. */
export function AuthLayout({ panelTitle, panelSubtitle, banner, showPreview = true, children }: AuthLayoutProps) {
  return (
    <JerinAuthShell showVisual={showPreview}>
      <header className="jerin-auth-status-intro">
        <h1>{panelTitle}</h1>
        <p>{panelSubtitle}</p>
      </header>
      {banner}
      <div className="jerin-auth-status-body">{children}</div>
    </JerinAuthShell>
  );
}
