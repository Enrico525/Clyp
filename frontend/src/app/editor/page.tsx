"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  api, cachedBlobUrl, fileUrl, sceneDuration,
  type FileInfo, type Motion, type Project, type RunState, type Scene, type Timeline,
} from "@/lib/api";
import { Preview } from "@/components/ai-tools";
import { Badge, Button, Card } from "@/components/ui";

export default function EditorPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-muted">Carregando…</p>}>
      <Editor />
    </Suspense>
  );
}

const MOTIONS: { value: Motion; label: string }[] = [
  { value: "zoom_in", label: "Aproximar" },
  { value: "zoom_out", label: "Afastar" },
  { value: "pan_left", label: "Panorâmica ←" },
  { value: "pan_right", label: "Panorâmica →" },
  { value: "none", label: "Parada" },
];
const INPUT = "w-full rounded-md border border-line bg-panel-2 px-2 py-1.5 text-sm";
const PX_PER_SECOND = 14;

function Editor() {
  const id = useSearchParams().get("id") ?? "";
  const [project, setProject] = useState<Project | null>(null);
  const [saved, setSaved] = useState<Timeline | null | undefined>(undefined);
  const [draft, setDraft] = useState<Timeline | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [run, setRun] = useState<RunState | null>(null);
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [reload, setReload] = useState(0);
  const wasRunning = useRef(false);

  // carrega projeto, timeline e arquivos
  useEffect(() => {
    if (!id) return;
    api<Project>(`/api/projects/${id}`).then(setProject, (e) => setMsg({ text: e.message, ok: false }));
    api<Timeline | null>(`/api/projects/${id}/timeline`).then((t) => {
      setSaved(t);
      setDraft(t ? structuredClone(t) : null);
      setSelected((cur) => cur ?? t?.scenes[0]?.id ?? null);
    }, (e) => setMsg({ text: e.message, ok: false }));
    api<FileInfo[]>(`/api/projects/${id}/files`).then(setFiles, () => {});
  }, [id, reload]);

  // acompanha a produção: 1,5 s enquanto roda; recarrega tudo quando termina
  useEffect(() => {
    if (!id) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const r = await api<RunState | null>(`/api/projects/${id}/run`);
        if (!alive) return;
        setRun(r);
        const running = r?.status === "running";
        if (wasRunning.current && !running) setReload((x) => x + 1);
        wasRunning.current = running;
        timer = setTimeout(poll, running ? 1500 : 5000);
      } catch {
        if (alive) timer = setTimeout(poll, 5000);
      }
    };
    poll();
    return () => { alive = false; clearTimeout(timer); };
  }, [id]);

  const running = run?.status === "running";
  const dirty = JSON.stringify(stripTotals(draft)) !== JSON.stringify(stripTotals(saved ?? null));

  const update = useCallback((fn: (t: Timeline) => void) => {
    setDraft((d) => {
      if (!d) return d;
      const next = structuredClone(d);
      fn(next);
      return next;
    });
  }, []);

  async function save(): Promise<boolean> {
    if (!draft) return false;
    try {
      const t = await api<Timeline>(`/api/projects/${id}/timeline`, { method: "PUT", body: JSON.stringify(stripTotals(draft)) });
      setSaved(t);
      setDraft(structuredClone(t));
      setMsg({ text: "Timeline salva.", ok: true });
      return true;
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : String(e), ok: false });
      return false;
    }
  }

  async function action(path: string, body?: object) {
    setMsg(null);
    if (dirty && !(await save())) return;
    try {
      const r = await api<RunState>(`/api/projects/${id}/${path}`, { method: "POST", body: body ? JSON.stringify(body) : undefined });
      setRun(r);
      wasRunning.current = true;
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : String(e), ok: false });
    }
  }

  if (!id) return <p className="p-8 text-sm text-bad">Projeto não informado.</p>;
  if (saved === undefined || !project) return <p className="p-8 text-sm text-muted">{msg?.text ?? "Carregando…"}</p>;

  const scene = draft?.scenes.find((s) => s.id === selected) ?? null;
  // cada fusão sobrepõe duas cenas: desconta da duração final, como a montagem faz
  const overlap = draft && draft.transition === "fade" ? Math.max(0, draft.scenes.length - 1) * draft.transition_duration : 0;
  const total = draft ? draft.scenes.reduce((a, s) => a + sceneDuration(s), 0) - overlap : 0;
  const music = files.filter((f) => f.kind === "audio" && !f.name.startsWith("cena-"));

  return (
    <div className="mx-auto max-w-7xl px-6 py-6">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-muted">
            <Link href={`/project/?id=${id}`} className="hover:text-fg">{project.name}</Link> · editor
          </p>
          <h1 className="truncate text-2xl font-semibold tracking-tight">{draft?.title ?? project.name}</h1>
          {draft && (
            <p className="mt-1 flex items-center gap-2 text-sm text-muted">
              <Badge>{project.aspect_ratio}</Badge> {draft.scenes.length} cenas · {total.toFixed(1)} s
            </p>
          )}
        </div>
        {draft && (
          <div className="flex gap-2">
            {running && <Button variant="ghost" onClick={() => api(`/api/projects/${id}/run/cancel`, { method: "POST" })}>Cancelar</Button>}
            {run?.status === "failed" && run.kind === "auto_video" && (
              <Button variant="ghost" disabled={running} onClick={() => action("auto", { request: draft.request || draft.title, replan: false })}>Reprocessar</Button>
            )}
            <Button variant="ghost" disabled={!dirty || running} onClick={save}>Salvar</Button>
            <Button disabled={running} onClick={() => action("render")}>Renderizar</Button>
          </div>
        )}
      </header>

      {msg && <p role="status" className={`mb-3 text-sm ${msg.ok ? "text-ok" : "text-bad"}`}>{msg.text}</p>}
      {run && (run.status === "running" || run.status === "failed") && <RunPanel run={run} />}

      {!draft ? (
        <StartForm projectId={id} running={running} onStarted={(r) => { setRun(r); wasRunning.current = true; }} />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
            <Card title="Preview">
              {draft.render ? (
                <div className="flex justify-center">
                  <Preview key={draft.render + reload} projectId={id} file={{ name: draft.render, folder: "exports", kind: "video", size: 0, modified: "" }} />
                </div>
              ) : (
                <p className="text-sm text-muted">{running ? "O vídeo aparece aqui quando a montagem terminar." : "Ainda não renderizado. Clique em Renderizar."}</p>
              )}
              {dirty && draft.render && <p className="mt-2 text-xs text-warn">Há alterações não renderizadas.</p>}
            </Card>
            {scene ? (
              <Inspector
                key={scene.id} projectId={id} scene={scene} index={draft.scenes.indexOf(scene)} count={draft.scenes.length}
                running={running}
                onChange={(fn) => update((t) => fn(t.scenes.find((s) => s.id === scene.id)!))}
                onMove={(d) => update((t) => {
                  const i = t.scenes.findIndex((s) => s.id === scene.id);
                  const j = i + d;
                  if (j < 0 || j >= t.scenes.length) return;
                  [t.scenes[i], t.scenes[j]] = [t.scenes[j], t.scenes[i]];
                })}
                onDelete={() => {
                  if (!window.confirm("Remover esta cena da timeline?")) return;
                  update((t) => { t.scenes = t.scenes.filter((s) => s.id !== scene.id); });
                  setSelected(null);
                }}
                onRegenerate={(what) => action(`scenes/${scene.id}/regenerate`, { what })}
              />
            ) : (
              <Card title="Cena"><p className="text-sm text-muted">Selecione uma cena na timeline.</p></Card>
            )}
          </div>

          <TimelineTracks
            projectId={id} t={draft} selected={selected} onSelect={setSelected}
            onAdd={() => {
              const s: Scene = { id: crypto.randomUUID().slice(0, 8), narration: "", visual_prompt: "", min_duration: 3, motion: "zoom_in", image: null, audio: null, audio_duration: null };
              update((t) => { t.scenes.push(s); });
              setSelected(s.id);
            }}
          />

          <Card title="Vídeo" className="mt-4">
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Field id="title" label="Título">
                <input id="title" value={draft.title} maxLength={200} onChange={(e) => update((t) => { t.title = e.target.value; })} className={INPUT} />
              </Field>
              <Field id="transition" label="Transição">
                <select id="transition" value={draft.transition} onChange={(e) => update((t) => { t.transition = e.target.value as Timeline["transition"]; })} className={INPUT}>
                  <option value="fade">Fusão</option>
                  <option value="none">Corte seco</option>
                </select>
              </Field>
              <Field id="tdur" label="Duração da transição (s)">
                <input id="tdur" type="number" min={0} max={2} step={0.1} value={draft.transition_duration}
                  onChange={(e) => update((t) => { t.transition_duration = clamp(Number(e.target.value), 0, 2); })} className={INPUT} />
              </Field>
              <Field id="music" label="Trilha sonora">
                <select id="music" value={draft.music ?? ""} onChange={(e) => update((t) => { t.music = e.target.value || null; })} className={INPUT}>
                  <option value="">sem trilha</option>
                  {music.map((f) => <option key={f.folder + f.name} value={f.name}>{f.name}</option>)}
                </select>
              </Field>
              <Field id="mvol" label={`Volume da trilha (${Math.round(draft.music_volume * 100)}%)`}>
                <input id="mvol" type="range" min={0} max={1} step={0.05} value={draft.music_volume}
                  onChange={(e) => update((t) => { t.music_volume = Number(e.target.value); })} className="w-full accent-rec" />
              </Field>
              <Field id="nvol" label={`Volume da narração (${Math.round(draft.narration_volume * 100)}%)`}>
                <input id="nvol" type="range" min={0} max={2} step={0.05} value={draft.narration_volume}
                  onChange={(e) => update((t) => { t.narration_volume = Number(e.target.value); })} className="w-full accent-rec" />
              </Field>
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={draft.subtitles} onChange={(e) => update((t) => { t.subtitles = e.target.checked; })} className="accent-rec" />
              Legendas no vídeo
            </label>
            {!music.length && <p className="mt-2 text-xs text-muted">Para usar trilha sonora, envie um arquivo de áudio na página do projeto.</p>}
          </Card>
        </>
      )}
    </div>
  );
}

function stripTotals(t: Timeline | null) {
  if (!t) return t;
  const rest = { ...t };
  delete rest.total_duration; // calculado pelo servidor, não faz parte do que se edita
  return rest;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-xs text-muted">{label}</label>
      {children}
    </div>
  );
}

function RunPanel({ run }: { run: RunState }) {
  const failed = run.status === "failed";
  return (
    <section className={`mb-4 rounded-lg border p-4 ${failed ? "border-bad/40 bg-bad/5" : "border-line bg-panel"}`} aria-live="polite">
      <div className="flex items-center gap-3">
        <span className={`text-sm font-medium ${failed ? "text-bad" : ""}`}>{failed ? "Falhou" : run.step}</span>
        <span className="ml-auto font-mono text-xs text-muted">{Math.round(run.progress * 100)}%</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded bg-panel-2" role="progressbar" aria-valuenow={Math.round(run.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full ${failed ? "bg-bad" : "bg-rec"} transition-[width] duration-500`} style={{ width: `${Math.max(2, run.progress * 100)}%` }} />
      </div>
      {run.error && <p className="mt-2 text-sm text-bad">{run.error}</p>}
      <ol className="mt-3 max-h-32 space-y-0.5 overflow-y-auto font-mono text-[11px] text-muted">
        {run.logs.slice(-8).map((l, i) => (
          <li key={i} className={l.level === "error" ? "text-bad" : ""}>{new Date(l.ts).toLocaleTimeString("pt-BR")} {l.message}</li>
        ))}
      </ol>
    </section>
  );
}

function StartForm({ projectId, running, onStarted }: { projectId: string; running: boolean; onStarted: (r: RunState) => void }) {
  const [request, setRequest] = useState("");
  const [seconds, setSeconds] = useState(60);
  const [error, setError] = useState<string | null>(null);
  return (
    <Card title="Este projeto ainda não tem vídeo">
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        try {
          onStarted(await api<RunState>(`/api/projects/${projectId}/auto`, { method: "POST", body: JSON.stringify({ request, seconds }) }));
        } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
      }}>
        <label htmlFor="sreq" className="sr-only">Descrição do vídeo</label>
        <textarea id="sreq" rows={3} minLength={5} required value={request} onChange={(e) => setRequest(e.target.value)}
          placeholder="Descreva o vídeo que o Clyp deve criar…" className={INPUT} />
        <div className="flex items-center gap-2">
          <label htmlFor="ssecs" className="sr-only">Duração</label>
          <select id="ssecs" value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} className="rounded-md border border-line bg-panel-2 px-2 py-1.5 text-sm">
            {[20, 30, 45, 60, 90, 120].map((s) => <option key={s} value={s}>{s} s</option>)}
          </select>
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
          <Button type="submit" disabled={running || request.trim().length < 5} className="ml-auto">Criar automaticamente</Button>
        </div>
      </form>
    </Card>
  );
}

function Thumb({ projectId, name, className }: { projectId: string; name: string | null; className: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!name) return;
    let alive = true;
    cachedBlobUrl(fileUrl(projectId, { folder: "generated", name })).then((u) => alive && setUrl(u), () => {});
    return () => { alive = false; };
  }, [projectId, name]);
  if (!name) return <div className={`${className} grid place-items-center bg-panel-2 text-[11px] text-muted`}>sem imagem</div>;
  // eslint-disable-next-line @next/next/no-img-element -- blob: autenticado; next/image não se aplica
  return url ? <img src={url} alt="" className={`${className} object-cover`} /> : <div className={`${className} bg-panel-2`} />;
}

function TimelineTracks({ projectId, t, selected, onSelect, onAdd }: {
  projectId: string; t: Timeline; selected: string | null; onSelect: (id: string) => void; onAdd: () => void;
}) {
  const block = (s: Scene) => ({ width: Math.max(56, sceneDuration(s) * PX_PER_SECOND) });
  const ring = (s: Scene) => (s.id === selected ? "ring-2 ring-rec" : "ring-1 ring-line");
  return (
    <Card title="Timeline" className="mt-4" action={<Button variant="ghost" onClick={onAdd}>+ Cena</Button>}>
      <div className="overflow-x-auto pb-2">
        <div className="grid w-max grid-cols-[88px_auto] gap-y-2 text-xs">
          <span className="self-center text-muted">Vídeo</span>
          <div className="flex gap-1">
            {t.scenes.map((s, i) => (
              <button key={s.id} onClick={() => onSelect(s.id)} style={block(s)} aria-pressed={s.id === selected}
                aria-label={`Cena ${i + 1}`} className={`relative h-16 overflow-hidden rounded ${ring(s)}`}>
                <Thumb projectId={projectId} name={s.image} className="h-full w-full" />
                <span className="absolute left-1 top-1 rounded bg-bg/80 px-1 font-mono text-[11px]">{i + 1}</span>
              </button>
            ))}
          </div>
          <span className="self-center text-muted">Narração</span>
          <div className="flex gap-1">
            {t.scenes.map((s) => (
              <button key={s.id} onClick={() => onSelect(s.id)} style={block(s)}
                className={`h-6 rounded px-1 text-left font-mono text-[11px] ${s.audio ? "bg-ok/15 text-ok" : "bg-panel-2 text-muted"} ${ring(s)}`}>
                {s.audio ? `${(s.audio_duration ?? 0).toFixed(1)} s` : s.narration ? "pendente" : "—"}
              </button>
            ))}
          </div>
          <span className="self-center text-muted">Legendas</span>
          <div className="flex gap-1">
            {t.scenes.map((s) => (
              <button key={s.id} onClick={() => onSelect(s.id)} style={block(s)}
                className={`h-6 truncate rounded bg-panel-2 px-1 text-left text-[11px] ${t.subtitles ? "" : "opacity-40"} ${ring(s)}`}>
                {s.narration || "—"}
              </button>
            ))}
          </div>
          <span className="self-center text-muted">Trilha</span>
          <div className="h-6 truncate rounded bg-panel-2 px-2 py-1 text-[11px] text-muted"
            style={{ width: t.scenes.reduce((a, s) => a + block(s).width + 4, 0) }}>
            {t.music ? `♪ ${t.music} · ${Math.round(t.music_volume * 100)}%` : "sem trilha"}
          </div>
        </div>
      </div>
    </Card>
  );
}

function Inspector({ projectId, scene, index, count, running, onChange, onMove, onDelete, onRegenerate }: {
  projectId: string; scene: Scene; index: number; count: number; running: boolean;
  onChange: (fn: (s: Scene) => void) => void; onMove: (d: -1 | 1) => void; onDelete: () => void;
  onRegenerate: (what: "image" | "narration") => void;
}) {
  return (
    <Card title={`Cena ${index + 1} de ${count}`} action={
      <div className="flex gap-1">
        <Button variant="ghost" disabled={index === 0} onClick={() => onMove(-1)} aria-label="Mover para a esquerda">←</Button>
        <Button variant="ghost" disabled={index === count - 1} onClick={() => onMove(1)} aria-label="Mover para a direita">→</Button>
        <Button variant="ghost" onClick={onDelete} className="text-bad">Remover</Button>
      </div>
    }>
      <Thumb projectId={projectId} name={scene.image} className="mb-3 max-h-56 w-full rounded" />
      <div className="space-y-3">
        <Field id="narration" label="Narração (pt-BR)">
          <textarea id="narration" rows={4} maxLength={2000} value={scene.narration}
            onChange={(e) => onChange((s) => { s.narration = e.target.value; })} className={INPUT} />
        </Field>
        <Field id="vprompt" label="Prompt da imagem (inglês funciona melhor)">
          <textarea id="vprompt" rows={3} maxLength={2000} value={scene.visual_prompt}
            onChange={(e) => onChange((s) => { s.visual_prompt = e.target.value; })} className={INPUT} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field id="motion" label="Movimento">
            <select id="motion" value={scene.motion} onChange={(e) => onChange((s) => { s.motion = e.target.value as Motion; })} className={INPUT}>
              {MOTIONS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </Field>
          <Field id="mindur" label="Duração mínima (s)">
            <input id="mindur" type="number" min={1} max={60} step={0.5} value={scene.min_duration}
              onChange={(e) => onChange((s) => { s.min_duration = clamp(Number(e.target.value), 1, 60); })} className={INPUT} />
          </Field>
        </div>
        <p className="text-xs text-muted">
          Duração na montagem: {sceneDuration(scene).toFixed(1)} s{scene.audio_duration ? ` (narração ${scene.audio_duration.toFixed(1)} s)` : ""}.
          Editar a narração descarta o áudio antigo ao salvar.
        </p>
        <div className="flex gap-2">
          <Button variant="ghost" disabled={running || !scene.visual_prompt.trim()} onClick={() => onRegenerate("image")} className="flex-1">Regenerar imagem</Button>
          <Button variant="ghost" disabled={running || !scene.narration.trim()} onClick={() => onRegenerate("narration")} className="flex-1">Regenerar narração</Button>
        </div>
      </div>
    </Card>
  );
}
