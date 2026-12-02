"use client";

import { useEffect, useState } from "react";
import { api, apiBlobUrl, fileUrl, type FileInfo } from "@/lib/api";
import { Button, Card } from "./ui";

type Result = { text: string; ok: boolean };

function useAction(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  async function run(fn: () => Promise<string>) {
    setBusy(true);
    setResult(null);
    try {
      setResult({ text: await fn(), ok: true });
    } catch (e) {
      setResult({ text: e instanceof Error ? e.message : String(e), ok: false });
    } finally {
      setBusy(false);
      onDone(); // sucesso ou falha: arquivos e histórico mudaram
    }
  }
  return { busy, result, run };
}

function ResultLine({ r }: { r: Result | null }) {
  return r ? <p role="status" className={`mt-2 whitespace-pre-wrap text-sm ${r.ok ? "text-muted" : "text-bad"}`}>{r.text}</p> : null;
}

const TEXTAREA = "w-full resize-y rounded-md border border-line bg-panel-2 p-2 text-sm";

export function NarrationTool({ projectId, onDone }: { projectId: string; onDone: () => void }) {
  const [text, setText] = useState("");
  const [voice, setVoice] = useState("");
  const [voices, setVoices] = useState<string[]>([]);
  const { busy, result, run } = useAction(onDone);

  useEffect(() => {
    api<{ voices: { items: string[] } }>("/api/settings/models").then((m) => setVoices(m.voices.items), () => {});
  }, []);

  return (
    <Card title="Narração (TTS)">
      <label htmlFor="narr" className="sr-only">Texto da narração</label>
      <textarea id="narr" rows={4} value={text} onChange={(e) => setText(e.target.value)} maxLength={5000}
        placeholder="Texto que será narrado…" className={TEXTAREA} />
      <div className="mt-2 flex gap-2">
        <label htmlFor="voice" className="sr-only">Voz</label>
        <select id="voice" value={voice} onChange={(e) => setVoice(e.target.value)}
          className="min-w-0 flex-1 rounded-md border border-line bg-panel-2 px-2 py-1.5 font-mono text-xs">
          <option value="">voz padrão</option>
          {voices.map((v) => <option key={v}>{v}</option>)}
        </select>
        <Button disabled={busy || !text.trim()} onClick={() => run(async () => {
          const r = await api<{ file: string }>(`/api/projects/${projectId}/ai/speech`, {
            method: "POST", body: JSON.stringify({ text, voice: voice || null }),
          });
          return `Áudio salvo: ${r.file}`;
        })}>{busy ? "Gerando…" : "Narrar"}</Button>
      </div>
      <ResultLine r={result} />
    </Card>
  );
}

export function ImageTool({ projectId, onDone }: { projectId: string; onDone: () => void }) {
  const [prompt, setPrompt] = useState("");
  const { busy, result, run } = useAction(onDone);
  return (
    <Card title="Imagem (ComfyUI)">
      <label htmlFor="img-prompt" className="sr-only">Descrição da imagem</label>
      <textarea id="img-prompt" rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={2000}
        placeholder="Ex.: legião romana marchando ao pôr do sol, cinematográfico, 35mm" className={TEXTAREA} />
      <div className="mt-2 flex justify-end">
        <Button disabled={busy || !prompt.trim()} onClick={() => run(async () => {
          const r = await api<{ file: string; width: number; height: number }>(`/api/projects/${projectId}/ai/image`, {
            method: "POST", body: JSON.stringify({ prompt }),
          });
          return `Imagem salva: ${r.file} (${r.width}×${r.height})`;
        })}>{busy ? "Gerando…" : "Gerar imagem"}</Button>
      </div>
      <ResultLine r={result} />
    </Card>
  );
}

/** Botão de transcrição para um arquivo de vídeo/áudio. */
export function TranscribeButton({ projectId, file, onDone }: { projectId: string; file: FileInfo; onDone: () => void }) {
  const { busy, result, run } = useAction(onDone);
  return (
    <>
      <button disabled={busy} className="text-xs text-muted hover:text-fg disabled:opacity-40"
        onClick={() => run(async () => {
          const r = await api<{ srt: string; text: string }>(`/api/projects/${projectId}/ai/transcribe`, {
            method: "POST", body: JSON.stringify({ file: file.name, folder: file.folder }),
          });
          return `Legenda: ${r.srt}\n${r.text.slice(0, 300)}${r.text.length > 300 ? "…" : ""}`;
        })}>{busy ? "Transcrevendo…" : "Transcrever"}</button>
      {result && <span className="sr-only" role="status">{result.ok ? "Transcrição concluída" : result.text}</span>}
      {result && !result.ok && <span className="text-xs text-bad" title={result.text}>falhou</span>}
    </>
  );
}

/** Preview de imagem/áudio/vídeo buscado com autenticação. */
export function Preview({ projectId, file }: { projectId: string; file: FileInfo }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    apiBlobUrl(fileUrl(projectId, file)).then((x) => { u = x; setUrl(x); }, (e) => setError(e.message));
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [projectId, file]);
  if (error) return <p className="text-xs text-bad">{error}</p>;
  if (!url) return <p className="text-xs text-muted">Carregando…</p>;
  // eslint-disable-next-line @next/next/no-img-element -- blob: autenticado e export estático; next/image não otimiza
  if (file.kind === "image") return <img src={url} alt={file.name} className="max-h-80 rounded border border-line" />;
  if (file.kind === "audio") return <audio src={url} controls className="w-full" />;
  if (file.kind === "video") return <video src={url} controls className="max-h-80 rounded border border-line" />;
  return <a href={url} download={file.name} className="text-xs text-rec hover:underline">Baixar {file.name}</a>;
}
