"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type Project } from "@/lib/api";
import { Button, Card } from "@/components/ui";

const ASPECTS: { value: Project["aspect_ratio"]; label: string }[] = [
  { value: "9:16", label: "Vertical 9:16 (Reels, TikTok, Shorts)" },
  { value: "16:9", label: "Horizontal 16:9 (YouTube)" },
  { value: "1:1", label: "Quadrado 1:1" },
  { value: "4:5", label: "Retrato 4:5 (feed)" },
];

export default function CreatePage() {
  const router = useRouter();
  const [request, setRequest] = useState("");
  const [seconds, setSeconds] = useState(60);
  const [aspect, setAspect] = useState<Project["aspect_ratio"]>("9:16");
  const [voice, setVoice] = useState("");
  const [voices, setVoices] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ voices: { items: string[] } }>("/api/settings/models").then((m) => setVoices(m.voices.items), () => {});
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const name = request.trim().split(/[.\n]/)[0].slice(0, 80) || "Novo vídeo";
      const project = await api<Project>("/api/projects", {
        method: "POST", body: JSON.stringify({ name, aspect_ratio: aspect, description: request.slice(0, 2000) }),
      });
      await api(`/api/projects/${project.id}/auto`, {
        method: "POST", body: JSON.stringify({ request, seconds, voice: voice || null }),
      });
      router.push(`/editor/?id=${project.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-8 py-8">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Criar vídeo</h1>
        <p className="mt-1 text-sm text-muted">
          Descreva o vídeo. O Clyp escreve o roteiro, divide em cenas, gera as imagens e a narração, cria as legendas e monta tudo.
        </p>
      </header>
      <Card title="Pedido">
        <form onSubmit={create} className="space-y-4">
          <div>
            <label htmlFor="req" className="sr-only">Descrição do vídeo</label>
            <textarea
              id="req" required minLength={5} maxLength={4000} rows={5} value={request} onChange={(e) => setRequest(e.target.value)}
              placeholder="Ex.: Um vídeo sobre a história do Império Romano, com imagens cinematográficas e tom épico."
              className="w-full resize-y rounded-md border border-line bg-panel-2 p-3 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="secs" className="mb-1 block text-xs text-muted">Duração</label>
              <select id="secs" value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} className={SELECT}>
                {[20, 30, 45, 60, 90, 120].map((s) => <option key={s} value={s}>{s} segundos</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="aspect" className="mb-1 block text-xs text-muted">Formato</label>
              <select id="aspect" value={aspect} onChange={(e) => setAspect(e.target.value as Project["aspect_ratio"])} className={SELECT}>
                {ASPECTS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="cvoice" className="mb-1 block text-xs text-muted">Voz</label>
              <select id="cvoice" value={voice} onChange={(e) => setVoice(e.target.value)} className={SELECT}>
                <option value="">padrão das configurações</option>
                {voices.map((v) => <option key={v}>{v}</option>)}
              </select>
            </div>
          </div>
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs text-muted">Leva alguns minutos: cerca de 30–45 s por imagem nesta GPU.</p>
            <Button type="submit" disabled={busy || request.trim().length < 5}>{busy ? "Iniciando…" : "Criar vídeo"}</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

const SELECT = "w-full rounded-md border border-line bg-panel-2 px-2 py-2 text-sm";
