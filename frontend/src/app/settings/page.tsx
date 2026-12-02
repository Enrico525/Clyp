"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button, Card } from "@/components/ui";

type MachineSettings = Record<
  "storage_dir" | "ollama_url" | "speech_url" | "comfyui_url" | "llm_model" | "stt_model" | "tts_model" | "tts_voice" | "image_checkpoint",
  string
>;
type Listing = { ok: boolean; items: string[]; error?: string };
type Models = { llm: Listing; speech: Listing; checkpoints: Listing; voices: Listing };

const ENGINE_FIELDS: [keyof MachineSettings, string][] = [
  ["ollama_url", "Ollama (LLM)"],
  ["speech_url", "Speaches (Whisper + TTS)"],
  ["comfyui_url", "ComfyUI (imagem/vídeo)"],
  ["storage_dir", "Pasta de armazenamento"],
];

export default function SettingsPage() {
  const [saved, setSaved] = useState<MachineSettings | null>(null);
  const [draft, setDraft] = useState<MachineSettings | null>(null);
  const [models, setModels] = useState<Models | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    api<MachineSettings>("/api/settings").then((s) => {
      setSaved(s);
      setDraft(s);
    }, (e) => setMsg({ text: e.message, ok: false }));
  }, []);

  useEffect(() => {
    api<Models>("/api/settings/models").then(setModels, (e) => setMsg({ text: e.message, ok: false }));
  }, [tick]);

  if (!draft || !saved) return <p className="p-8 text-sm text-muted">{msg?.text ?? "Carregando…"}</p>;

  const set = (k: keyof MachineSettings) => (v: string) => setDraft({ ...draft, [k]: v });
  const changed = (Object.keys(draft) as (keyof MachineSettings)[]).filter((k) => draft[k] !== saved[k]);

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const patch = Object.fromEntries(changed.map((k) => [k, draft![k]]));
      const s = await api<MachineSettings>("/api/settings", { method: "PATCH", body: JSON.stringify(patch) });
      setSaved(s);
      setDraft(s);
      setMsg({ text: "Configurações salvas neste computador.", ok: true });
      setTick((t) => t + 1);
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : String(e), ok: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-8 py-8">
      <header className="mb-8 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Configurações</h1>
          <p className="mt-1 text-sm text-muted">Valem só para este computador.</p>
        </div>
        <Button disabled={busy || !changed.length} onClick={save}>{busy ? "Salvando…" : "Salvar"}</Button>
      </header>
      {msg && <p role="status" className={`mb-4 text-sm ${msg.ok ? "text-ok" : "text-bad"}`}>{msg.text}</p>}

      <div className="grid gap-4">
        <Card title="Motores e armazenamento">
          <div className="grid gap-3">
            {ENGINE_FIELDS.map(([k, label]) => (
              <Field key={k} id={k} label={label}>
                <input id={k} value={draft[k]} onChange={(e) => set(k)(e.target.value)} className={INPUT} />
              </Field>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">Para usar a GPU de outro PC da rede, troque 127.0.0.1 pelo IP dele (ex.: http://192.168.0.10:11434).</p>
        </Card>

        <Card title="Modelos padrão" action={<Button variant="ghost" onClick={() => setTick((t) => t + 1)}>Atualizar listas</Button>}>
          <div className="grid gap-3">
            <ModelSelect id="llm_model" label="Roteiro e planejamento (LLM)" value={draft.llm_model} onChange={set("llm_model")} listing={models?.llm} />
            <ModelSelect id="stt_model" label="Transcrição (Whisper)" value={draft.stt_model} onChange={set("stt_model")} listing={models?.speech} filter={(m) => /whisper/i.test(m)} />
            <ModelSelect id="tts_model" label="Narração (TTS)" value={draft.tts_model} onChange={set("tts_model")} listing={models?.speech} filter={(m) => !/whisper/i.test(m)} />
            <ModelSelect id="tts_voice" label="Voz" value={draft.tts_voice} onChange={set("tts_voice")} listing={models?.voices} />
            <ModelSelect id="image_checkpoint" label="Imagem (checkpoint do ComfyUI)" value={draft.image_checkpoint} onChange={set("image_checkpoint")} listing={models?.checkpoints} />
          </div>
        </Card>
      </div>
    </div>
  );
}

const INPUT = "w-full rounded-md border border-line bg-panel-2 px-3 py-2 font-mono text-xs";

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs text-muted">{label}</label>
      {children}
    </div>
  );
}

function ModelSelect({ id, label, value, onChange, listing, filter = () => true }: {
  id: string; label: string; value: string; onChange: (v: string) => void; listing?: Listing; filter?: (m: string) => boolean;
}) {
  const items = (listing?.items ?? []).filter(filter);
  const options = items.includes(value) ? items : [value, ...items]; // mantém o valor salvo mesmo se não instalado
  return (
    <Field id={id} label={label}>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={INPUT}>
        {options.map((m) => <option key={m} value={m}>{m}{items.includes(m) ? "" : " (não instalado)"}</option>)}
      </select>
      {listing && !listing.ok && <p className="mt-1 text-xs text-bad">{listing.error}</p>}
    </Field>
  );
}
