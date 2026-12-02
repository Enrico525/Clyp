"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type Project } from "@/lib/api";
import { Badge, Button, Card, formatDate } from "@/components/ui";

const ASPECTS: Project["aspect_ratio"][] = ["16:9", "9:16", "1:1", "4:5"];

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    api<Project[]>("/api/projects").then(setProjects, (e) => setError(e.message));
  }, [tick]);

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Projetos</h1>
        <p className="mt-1 text-sm text-muted">Cada projeto guarda os arquivos numa pasta local deste computador.</p>
      </header>
      <div className="grid gap-4 lg:grid-cols-3">
        <NewProject onCreated={() => setTick((t) => t + 1)} />
        <Card title="Seus projetos" className="lg:col-span-2">
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
          {!projects && !error && <p className="text-sm text-muted">Carregando…</p>}
          {projects?.length === 0 && <p className="text-sm text-muted">Nenhum projeto ainda. Crie o primeiro ao lado.</p>}
          <ul className="divide-y divide-line">
            {projects?.map((p) => (
              <li key={p.id}>
                <Link href={`/project/?id=${p.id}`} className="flex items-center gap-3 py-3 hover:text-rec">
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  <Badge>{p.aspect_ratio}</Badge>
                  <span className="w-32 text-right text-xs text-muted">{formatDate(p.updated_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function NewProject({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [aspect, setAspect] = useState<Project["aspect_ratio"]>("9:16");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api<Project>("/api/projects", { method: "POST", body: JSON.stringify({ name: name.trim(), aspect_ratio: aspect }) });
      setName("");
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Novo projeto">
      <form onSubmit={create} className="space-y-3">
        <div>
          <label htmlFor="pname" className="mb-1 block text-xs text-muted">Nome</label>
          <input
            id="pname" required maxLength={200} value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Império Romano em 60 s"
            className="w-full rounded-md border border-line bg-panel-2 px-3 py-2 text-sm"
          />
        </div>
        <fieldset>
          <legend className="mb-1 text-xs text-muted">Formato</legend>
          <div className="flex gap-1">
            {ASPECTS.map((a) => (
              <button
                key={a} type="button" onClick={() => setAspect(a)} aria-pressed={aspect === a}
                className={`flex-1 rounded-md border px-2 py-1.5 font-mono text-xs ${aspect === a ? "border-rec text-rec" : "border-line text-muted hover:text-fg"}`}
              >
                {a}
              </button>
            ))}
          </div>
        </fieldset>
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        <Button type="submit" disabled={busy || !name.trim()} className="w-full">{busy ? "Criando…" : "Criar projeto"}</Button>
      </form>
    </Card>
  );
}
