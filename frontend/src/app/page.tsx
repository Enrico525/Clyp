"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, apiBase, type EngineResult, type Hardware, type Project, type ServiceStatus } from "@/lib/api";
import { JobList } from "@/components/job-list";
import { Badge, Button, Card, formatDate, StatusDot } from "@/components/ui";

function RecentProjects() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Project[]>("/api/projects").then(setProjects, (e) => setError(e.message));
  }, []);
  return (
    <Card title="Projetos recentes" action={<Link href="/projects/" className="text-xs text-muted hover:text-fg">Ver todos</Link>}>
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      {projects?.length === 0 && (
        <Link href="/projects/" className="text-sm text-rec hover:underline">Criar o primeiro projeto</Link>
      )}
      <ul className="space-y-2">
        {projects?.slice(0, 5).map((p) => (
          <li key={p.id}>
            <Link href={`/project/?id=${p.id}`} className="flex items-center gap-2 text-sm hover:text-rec">
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              <span className="text-xs text-muted">{formatDate(p.updated_at)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const SERVICE_LABEL: Record<string, string> = {
  ollama: "Ollama (LLM)",
  speech: "Speaches (Whisper + TTS)",
  voicestudio: "VoiceStudio (voz e clonagem)",
  comfyui: "ComfyUI (imagem/vídeo)",
  ffmpeg: "FFmpeg (render)",
  supabase: "Supabase (conta/dados)",
};

export default function Dashboard() {
  const [backendError, setBackendError] = useState<string | null>(null);
  const [hw, setHw] = useState<Hardware | null>(null);
  const [services, setServices] = useState<ServiceStatus[] | null>(null);

  const [tick, setTick] = useState(0);
  const [jobsKey, setJobsKey] = useState(0);

  useEffect(() => {
    let alive = true;
    Promise.all([api<Hardware>("/api/system/hardware"), api<ServiceStatus[]>("/api/system/services")])
      .then(([h, s]) => {
        if (!alive) return;
        setHw(h);
        setServices(s);
        setBackendError(null);
      })
      .catch((e) => alive && setBackendError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [tick]);

  const refresh = useCallback(() => {
    setServices(null);
    setTick((t) => t + 1);
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <header className="mb-8 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-muted">Estado do estúdio e dos motores de IA nesta máquina.</p>
        </div>
        {hw && <Badge tone={hw.profile === "gpu" ? "ok" : "muted"}>perfil {hw.profile}</Badge>}
      </header>

      {backendError && (
        <div role="alert" className="mb-6 rounded-lg border border-bad/40 bg-bad/10 px-4 py-3 text-sm">
          Backend inacessível em <code className="font-mono">{apiBase()}</code>: {backendError}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card
          title="Serviços"
          className="lg:col-span-2"
          action={<Button variant="ghost" onClick={refresh}>Verificar</Button>}
        >
          <ul className="divide-y divide-line">
            {(services ?? Object.keys(SERVICE_LABEL).map((name) => ({ name, status: "loading" as const, detail: "", url: null }))).map((s) => (
              <li key={s.name} className="flex items-center gap-4 py-2.5">
                <span className="w-52 text-sm">{SERVICE_LABEL[s.name] ?? s.name}</span>
                <StatusDot status={s.status} />
                <span className="ml-auto truncate font-mono text-xs text-muted" title={s.detail}>{s.url ?? s.detail}</span>
              </li>
            ))}
          </ul>
        </Card>

        <HardwareCard hw={hw} />
        <EnginesCard onDone={refresh} />
        <LlmCard
          ollamaOnline={services?.find((s) => s.name === "ollama")?.status === "online"}
          onDone={() => setJobsKey((k) => k + 1)}
        />

        <RecentProjects />
        <Card title="Atividade recente" className="lg:col-span-2">
          <JobList limit={8} refreshKey={jobsKey} />
        </Card>
      </div>
    </div>
  );
}

function HardwareCard({ hw }: { hw: Hardware | null }) {
  if (!hw) return <Card title="Hardware"><p className="text-sm text-muted">Detectando…</p></Card>;
  const rows: [string, string][] = [
    ["CPU", `${hw.cpu} · ${hw.cpu_threads} threads`],
    ["RAM", `${hw.ram_gb} GB`],
    ...hw.gpus.map((g): [string, string] => ["GPU", `${g.name} · ${(g.vram_total_mb / 1024).toFixed(0)} GB VRAM`]),
  ];
  if (!hw.gpus.length) rows.push(["GPU", "nenhuma NVIDIA detectada"]);
  return (
    <Card title="Hardware">
      <dl className="space-y-2 text-sm">
        {rows.map(([k, v], i) => (
          <div key={i} className="flex gap-3">
            <dt className="w-10 shrink-0 text-muted">{k}</dt>
            <dd className="min-w-0 break-words">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-muted">
        {hw.profile === "gpu"
          ? "Imagem e vídeo podem rodar localmente."
          : "Sem GPU compatível: imagem e vídeo usarão um PC da rede ou APIs externas."}
      </p>
    </Card>
  );
}

function EnginesCard({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<EngineResult | null>(null);

  async function run(action: "up" | "down") {
    setBusy(true);
    setResult(null);
    try {
      setResult(await api<EngineResult>(`/api/engines/${action}`, { method: "POST" }));
    } catch (e) {
      setResult({ ok: false, output: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
      onDone();
    }
  }

  return (
    <Card title="Motores (Docker)">
      <div className="flex gap-2">
        <Button disabled={busy} onClick={() => run("up")}>{busy ? "Executando…" : "Iniciar"}</Button>
        <Button variant="ghost" disabled={busy} onClick={() => run("down")}>Parar</Button>
      </div>
      {result && (
        <pre className={`mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-bg p-2 font-mono text-[11px] ${result.ok ? "text-muted" : "text-bad"}`}>
          {result.output || (result.ok ? "ok" : "falhou")}
        </pre>
      )}
    </Card>
  );
}

function LlmCard({ ollamaOnline, onDone }: { ollamaOnline: boolean; onDone: () => void }) {
  const [models, setModels] = useState<string[]>([]);
  const [model, setModel] = useState("");
  const [prompt, setPrompt] = useState("Escreva uma frase de abertura para um vídeo sobre o Império Romano.");
  const [out, setOut] = useState<{ text: string; ok: boolean; ms?: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ollamaOnline) return;
    api<string[]>("/api/llm/models")
      .then((m) => {
        setModels(m);
        setModel((cur) => cur || m[0] || "");
      })
      .catch((e) => setOut({ text: String(e.message ?? e), ok: false }));
  }, [ollamaOnline]);

  async function generate() {
    setBusy(true);
    setOut(null);
    const t0 = performance.now();
    try {
      const r = await api<{ response: string }>("/api/llm/generate", {
        method: "POST",
        body: JSON.stringify({ model, prompt }),
      });
      setOut({ text: r.response, ok: true, ms: performance.now() - t0 });
    } catch (e) {
      setOut({ text: e instanceof Error ? e.message : String(e), ok: false });
    } finally {
      setBusy(false);
      onDone(); // sucesso ou falha, a tarefa entrou no histórico
    }
  }

  const disabledReason = !ollamaOnline ? "Ollama offline" : !models.length ? "Nenhum modelo instalado (ex.: ollama pull qwen3:8b)" : null;

  return (
    <Card title="Teste do LLM" className="lg:col-span-2">
      {disabledReason ? (
        <p className="text-sm text-muted">{disabledReason}</p>
      ) : (
        <div className="space-y-3">
          <div className="flex gap-2">
            <label className="sr-only" htmlFor="model">Modelo</label>
            <select
              id="model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="rounded-md border border-line bg-panel-2 px-2 py-1.5 font-mono text-xs"
            >
              {models.map((m) => <option key={m}>{m}</option>)}
            </select>
            <Button disabled={busy || !prompt.trim()} onClick={generate} className="ml-auto">
              {busy ? "Gerando…" : "Gerar"}
            </Button>
          </div>
          <label className="sr-only" htmlFor="prompt">Prompt</label>
          <textarea
            id="prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            className="w-full resize-y rounded-md border border-line bg-panel-2 p-2 text-sm"
          />
          {out && (
            <div className={`rounded-md bg-bg p-3 text-sm ${out.ok ? "" : "text-bad"}`}>
              <p className="whitespace-pre-wrap">{out.text}</p>
              {out.ms && <p className="mt-2 font-mono text-[11px] text-muted">{(out.ms / 1000).toFixed(1)} s</p>}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
