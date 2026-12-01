import Link from "next/link";
import { Badge } from "./ui";

// Itens sem `href` ainda não existem: ficam visíveis, desabilitados, com a fase em que chegam.
const NAV: { label: string; href?: string; phase?: number }[] = [
  { label: "Dashboard", href: "/" },
  { label: "Projetos", phase: 2 },
  { label: "Criar vídeo", phase: 4 },
  { label: "Editor", phase: 5 },
  { label: "Configurações", phase: 3 },
];

export function Sidebar() {
  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-line bg-panel">
      <div className="flex items-center gap-2 px-5 py-5">
        <span className="h-3 w-3 rounded-full bg-rec shadow-[0_0_12px] shadow-rec/60" aria-hidden />
        <span className="text-lg font-semibold tracking-tight">Clyp</span>
        <span className="ml-auto font-mono text-[11px] text-muted">v0.1</span>
      </div>
      <nav className="flex flex-col gap-0.5 px-2">
        {NAV.map((item) =>
          item.href ? (
            <Link key={item.label} href={item.href} className="rounded-md bg-panel-2 px-3 py-2 text-sm text-fg">
              {item.label}
            </Link>
          ) : (
            <span key={item.label} className="flex items-center justify-between rounded-md px-3 py-2 text-sm text-muted/60" aria-disabled>
              {item.label}
              <Badge>Fase {item.phase}</Badge>
            </span>
          ),
        )}
      </nav>
    </aside>
  );
}
