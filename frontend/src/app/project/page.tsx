"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { api, type FileInfo, type Project } from "@/lib/api";
import { ImageTool, NarrationTool, Preview, TranscribeButton } from "@/components/ai-tools";
import { JobList } from "@/components/job-list";
import { Badge, Button, Card, formatBytes, formatDate } from "@/components/ui";

// Export estático não tem rotas dinâmicas em runtime: o id vem na query (?id=).
export default function ProjectPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-muted">Carregando…</p>}>
      <ProjectDetail />
    </Suspense>
  );
}

function ProjectDetail() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const bump = () => setRefresh((r) => r + 1);

  useEffect(() => {
    api<Project>(`/api/projects/${encodeURIComponent(id)}`).then(setProject, (e) => setError(e.message));
  }, [id]);

  async function remove() {
    if (!project) return;
    const ok = window.confirm(
      `Excluir "${project.name}"?\n\nO projeto e TODOS os arquivos dele neste computador serão apagados. Não dá para desfazer.`,
    );
    if (!ok) return;
    try {
      await api(`/api/projects/${project.id}`, { method: "DELETE" });
      router.push("/projects/");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  if (error) return <p role="alert" className="p-8 text-sm text-bad">{error}</p>;
  if (!project) return <p className="p-8 text-sm text-muted">Carregando…</p>;

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <header className="mb-8 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight">{project.name}</h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted">
            <Badge>{project.aspect_ratio}</Badge> criado em {formatDate(project.created_at)}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/editor/?id=${project.id}`} className="rounded-md bg-rec px-3 py-1.5 text-sm font-medium text-white hover:bg-rec/90">Abrir editor</Link>
          <Button variant="ghost" onClick={remove} className="text-bad">Excluir projeto</Button>
        </div>
      </header>
      <div className="grid gap-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <NarrationTool projectId={project.id} onDone={bump} />
          <ImageTool projectId={project.id} onDone={bump} />
        </div>
        <Files projectId={project.id} refreshKey={refresh} onChanged={bump} />
        <Card title="Histórico de tarefas">
          <JobList projectId={project.id} limit={50} refreshKey={refresh} />
        </Card>
      </div>
    </div>
  );
}

const FOLDER_LABEL: Record<string, string> = { uploads: "enviado", generated: "gerado", audio: "áudio" };

function Files({ projectId, refreshKey, onChanged }: { projectId: string; refreshKey: number; onChanged: () => void }) {
  const [files, setFiles] = useState<FileInfo[] | null>(null);
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<FileInfo[]>(`/api/projects/${projectId}/files`).then(setFiles, (e) => setStatus({ text: e.message, ok: false }));
  }, [projectId, refreshKey]);

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    setStatus(null);
    const failed: string[] = [];
    for (const f of Array.from(list)) {
      const form = new FormData();
      form.append("file", f);
      try {
        await api(`/api/projects/${projectId}/files`, { method: "POST", body: form });
      } catch (e) {
        failed.push(`${f.name}: ${e instanceof Error ? e.message : e}`);
      }
    }
    setBusy(false);
    setStatus(failed.length ? { text: failed.join("\n"), ok: false } : { text: `${list.length} arquivo(s) enviado(s).`, ok: true });
    if (input.current) input.current.value = "";
    onChanged();
  }

  return (
    <Card
      title="Arquivos"
      action={
        <>
          <input
            ref={input} type="file" multiple className="sr-only" id="upload"
            accept="video/*,audio/*,image/*,.srt,.vtt,.txt,.md"
            onChange={(e) => upload(e.target.files)}
          />
          <Button disabled={busy} onClick={() => input.current?.click()}>{busy ? "Enviando…" : "Enviar arquivos"}</Button>
        </>
      }
    >
      {status && <p role="status" className={`mb-3 whitespace-pre-line text-sm ${status.ok ? "text-ok" : "text-bad"}`}>{status.text}</p>}
      {!files && <p className="text-sm text-muted">Carregando…</p>}
      {files?.length === 0 && <p className="text-sm text-muted">Nenhum arquivo. Envie vídeos, áudios, imagens ou legendas.</p>}
      <ul className="divide-y divide-line">
        {files?.map((f) => {
          const key = `${f.folder}/${f.name}`;
          return (
            <li key={key} className="py-2 text-sm">
              <div className="flex items-center gap-3">
                <Badge>{f.kind}</Badge>
                <button onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key}
                  className="min-w-0 flex-1 truncate text-left hover:text-rec">{f.name}</button>
                {(f.kind === "video" || f.kind === "audio") && <TranscribeButton projectId={projectId} file={f} onDone={onChanged} />}
                <span className="w-14 text-xs text-muted">{FOLDER_LABEL[f.folder] ?? f.folder}</span>
                <span className="w-16 text-right font-mono text-xs text-muted">{formatBytes(f.size)}</span>
                <span className="w-32 text-right text-xs text-muted">{formatDate(f.modified)}</span>
              </div>
              {open === key && <div className="mt-2"><Preview projectId={projectId} file={f} /></div>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
