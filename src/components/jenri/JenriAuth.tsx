import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { JerinAuthShell } from "@/components/auth/JerinAuthShell";
import "@/styles/jenri.css";

const ASSETS = "/jenri/";

export function JenriAuthLayout({ children, page }: { children: ReactNode; page: "sign-in" | "sign-up" }) {
  return <div className={`jenri jenri-auth-${page === "sign-in" ? "signin" : "signup"}`}>
    <JerinAuthShell kind={page}>
      {children}
      <p className="jerin-auth-legal">By continuing, you agree to the <a href="/terms-of-service" target="_blank" rel="noreferrer">Terms of Service</a> and <a href="/privacy-policy" target="_blank" rel="noreferrer">Privacy Policy</a>.</p>
    </JerinAuthShell>
  </div>;
}

export function JenriAuthIntro({
  title, subtitle, accountSwitch,
}: {
  title: string;
  subtitle?: string;
  accountSwitch: ReactNode;
}) {
  return <><header className="jenri-auth-intro">
    <h1>{title}</h1>
    {subtitle && <p className="jenri-auth-subtitle">{subtitle}</p>}
  </header><p className="jenri-auth-switch">{accountSwitch}</p></>;
}

export function JenriPasswordField(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label?: string }) {
  const { label = "Password", id, ...inputProps } = props;
  const [visible, setVisible] = useState(false);
  return <div className="jenri-password-group">
    <input className="jenri-field" id={id} type={visible ? "text" : "password"} aria-label={label}
      placeholder={label} {...inputProps} />
    <button type="button" className="jenri-password-toggle"
      aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible(v => !v)}>
      {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
    </button>
  </div>;
}

export function JenriSocialButton({ provider, busy, action = "Sign in", ...buttonProps }: ButtonHTMLAttributes<HTMLButtonElement> & {
  provider: "google"; busy?: boolean; action?: "Sign in" | "Sign up";
}) {
  return <button type="button" className="jenri-social-button" data-provider={provider} disabled={busy || buttonProps.disabled} {...buttonProps}>
    {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> :
      <img src={ASSETS + provider + ".svg"} alt="" aria-hidden="true" width={18} height={18} />}
    <span>{`${action} with Google`}</span>
  </button>;
}
