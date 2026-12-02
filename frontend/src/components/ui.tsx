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
  return <span className={`rounded border px-1.5 py-0.5 font-mono text-[11px] uppercase ${tones[tone]}`}>{children}</span>;
}

export function formatBytes(n: number) {
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(i ? 1 : 0)} ${units[i]}`;
}

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

const JOB_TONE = { succeeded: "text-ok", failed: "text-bad", running: "text-warn", queued: "text-muted", cancelled: "text-muted" };
const JOB_LABEL = { succeeded: "concluído", failed: "falhou", running: "executando", queued: "na fila", cancelled: "cancelado" };

export function JobStatus({ status }: { status: keyof typeof JOB_TONE }) {
  return <span className={`text-xs ${JOB_TONE[status]}`}>{JOB_LABEL[status]}</span>;
}

export function duration(start: string | null, end: string | null) {
  if (!start || !end) return "—";
  const s = (new Date(end).getTime() - new Date(start).getTime()) / 1000;
  return s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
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
