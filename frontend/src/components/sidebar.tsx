"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "./auth";
import { Badge } from "./ui";

// Itens sem `href` ainda não existem: ficam visíveis, desabilitados, com a fase em que chegam.
const NAV: { label: string; href?: string; phase?: number }[] = [
  { label: "Dashboard", href: "/" },
  { label: "Projetos", href: "/projects/" },
  { label: "Criar vídeo", phase: 4 },
  { label: "Editor", phase: 5 },
  { label: "Configurações", href: "/settings/" },
];

export function Sidebar() {
  const path = usePathname();
  const session = useSession();
  // "/projects/" e o detalhe "/project/?id=" acendem o mesmo item.
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href.slice(0, -2)));

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-line bg-panel">
      <div className="flex items-center gap-2 px-5 py-5">
        <span className="h-3 w-3 rounded-full bg-rec shadow-[0_0_12px] shadow-rec/60" aria-hidden />
        <span className="text-lg font-semibold tracking-tight">Clyp</span>
        <span className="ml-auto font-mono text-[11px] text-muted">v0.2</span>
      </div>
      <nav className="flex flex-col gap-0.5 px-2">
        {NAV.map((item) =>
          item.href ? (
            <Link
              key={item.label}
              href={item.href}
              aria-current={active(item.href) ? "page" : undefined}
              className={`rounded-md px-3 py-2 text-sm ${active(item.href) ? "bg-panel-2 text-fg" : "text-muted hover:bg-panel-2 hover:text-fg"}`}
            >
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
      {session && (
        <div className="mt-auto border-t border-line px-4 py-4">
          <p className="truncate text-xs text-muted" title={session.user.email}>{session.user.email}</p>
          <button onClick={signOut} className="mt-1 text-xs text-muted hover:text-fg">Sair</button>
        </div>
      )}
    </aside>
  );
}
