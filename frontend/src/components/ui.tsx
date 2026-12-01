import type { ReactNode } from "react";

export function Card({ title, action, children, className = "" }: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-lg border border-line bg-panel ${className}`}>
      <header className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="text-xs font-medium uppercase tracking-wider text-muted">{title}</h2>
        {action}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

const DOT = { online: "bg-ok", offline: "bg-bad", not_configured: "bg-warn", loading: "bg-muted animate-pulse" };
const LABEL = { online: "online", offline: "offline", not_configured: "não configurado", loading: "verificando" };

export function StatusDot({ status }: { status: keyof typeof DOT }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs text-muted">
      <span className={`h-2 w-2 rounded-full ${DOT[status]}`} aria-hidden />
      {LABEL[status]}
    </span>
  );
}

export function Badge({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "rec" | "ok" }) {
  const tones = {
    muted: "border-line text-muted",
    rec: "border-rec/40 text-rec",
    ok: "border-ok/40 text-ok",
  };
  return <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${tones[tone]}`}>{children}</span>;
}

export function Button({ children, variant = "primary", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost";
}) {
  const styles = {
    primary: "bg-rec text-white hover:bg-rec/90",
    ghost: "border border-line text-fg hover:bg-panel-2",
  };
  return (
    <button
      {...props}
      className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${styles[variant]} ${props.className ?? ""}`}
    >
      {children}
    </button>
  );
}
