"use client";

import { useEffect, useState } from "react";
import { api, type Job } from "@/lib/api";
import { duration, formatDate, JobStatus } from "./ui";

const KIND_LABEL: Record<string, string> = {
  llm: "Geração de texto (LLM)",
  transcribe: "Transcrição e legendas",
  tts: "Narração (TTS)",
  image: "Imagem (ComfyUI)",
  auto_video: "Vídeo automático",
  regenerate_scene: "Regenerar cena",
  render: "Renderização",
};

export function JobList({ projectId, limit = 10, refreshKey = 0 }: { projectId?: string; limit?: number; refreshKey?: number }) {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams({ limit: String(limit) });
    if (projectId) q.set("project_id", projectId);
    api<Job[]>(`/api/jobs?${q}`).then(setJobs, (e) => setError(e.message));
  }, [projectId, limit, refreshKey]);

  if (error) return <p role="alert" className="text-sm text-bad">{error}</p>;
  if (!jobs) return <p className="text-sm text-muted">Carregando…</p>;
  if (!jobs.length) return <p className="text-sm text-muted">Nenhuma tarefa ainda.</p>;

  return (
    <table className="w-full text-sm">
      <thead className="text-left text-xs text-muted">
        <tr>
          <th className="pb-2 font-normal">Tarefa</th>
          <th className="pb-2 font-normal">Status</th>
          <th className="pb-2 font-normal">Duração</th>
          <th className="pb-2 font-normal">Início</th>
          <th className="pb-2 font-normal">Máquina</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {jobs.map((j) => (
          <tr key={j.id} title={j.error ?? undefined}>
            <td className="py-2">{KIND_LABEL[j.kind] ?? j.kind}</td>
            <td className="py-2"><JobStatus status={j.status} /></td>
            <td className="py-2 font-mono text-xs">{duration(j.started_at, j.finished_at)}</td>
            <td className="py-2 text-xs text-muted">{formatDate(j.created_at)}</td>
            <td className="py-2 font-mono text-xs text-muted">{j.machine_id ?? "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
