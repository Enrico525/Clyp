"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button, Card } from "@/components/ui";

type MachineSettings = Record<
  | "storage_dir" | "ollama_url" | "speech_url" | "voicestudio_url" | "comfyui_url" | "llm_model" | "stt_model"
  | "tts_provider" | "tts_model" | "tts_voice" | "voicestudio_voice" | "image_checkpoint",
  string
>;
type Listing = { ok: boolean; items: string[]; error?: string };
type Models = { llm: Listing; speech: Listing; checkpoints: Listing; voices: Listing; tts_provider: string };

const ENGINE_FIELDS: [keyof MachineSettings, string][] = [
  ["ollama_url", "Ollama (LLM)"],
  ["speech_url", "Speaches (Whisper + Kokoro/Piper)"],
  ["voicestudio_url", "VoiceStudio (OmniVoice)"],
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
            <Field id="tts_provider" label="Motor de voz (narração)">
              <select id="tts_provider" value={draft.tts_provider} onChange={(e) => set("tts_provider")(e.target.value)} className={INPUT}>
                <option value="speaches">Kokoro / Piper (licença aberta, uso comercial)</option>
                <option value="voicestudio">VoiceStudio · OmniVoice (mais natural, clonagem, NÃO comercial)</option>
              </select>
            </Field>
            {draft.tts_provider === "speaches" ? (
              <>
                <ModelSelect id="tts_model" label="Modelo de voz" value={draft.tts_model} onChange={set("tts_model")} listing={models?.speech} filter={(m) => !/whisper/i.test(m)} />
                <ModelSelect id="tts_voice" label="Voz" value={draft.tts_voice} onChange={set("tts_voice")}
                  listing={models?.tts_provider === "speaches" ? models.voices : undefined} />
              </>
            ) : (
              <ModelSelect id="voicestudio_voice" label="Voz (alloy = padrão; ou uma voz clonada)" value={draft.voicestudio_voice}
                onChange={set("voicestudio_voice")} listing={models?.tts_provider === "voicestudio" ? models.voices : undefined} />
            )}
            {models && models.tts_provider !== draft.tts_provider && (
              <p className="text-xs text-warn">Salve para carregar as vozes do motor escolhido.</p>
            )}
            <ModelSelect id="image_checkpoint" label="Imagem (checkpoint do ComfyUI)" value={draft.image_checkpoint} onChange={set("image_checkpoint")} listing={models?.checkpoints} />
          </div>
        </Card>

        <CloneVoice onCreated={() => setTick((t) => t + 1)} />
      </div>
    </div>
  );
}

const INPUT = "w-full rounded-md border border-line bg-panel-2 px-3 py-2 font-mono text-xs";

type Profile = { id: string; name: string };

function CloneVoice({ onCreated }: { onCreated: () => void }) {
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [name, setName] = useState("");
  const [refText, setRefText] = useState("");
  const [basis, setBasis] = useState<"" | "own_voice" | "speaker_permission">("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    api<Profile[]>("/api/settings/voices").then(setProfiles, (e) => setMsg({ text: e.message, ok: false }));
  }, [tick]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !basis) return;
    setBusy(true);
    setMsg(null);
    const form = new FormData();
    form.append("name", name.trim());
    form.append("basis", basis);
    form.append("ref_text", refText);
    form.append("file", file);
    try {
      const p = await api<Profile>("/api/settings/voices", { method: "POST", body: form });
      setMsg({ text: `Voz "${p.name}" criada. Escolha-a em "Voz" acima e salve.`, ok: true });
      setName(""); setRefText(""); setBasis(""); setFile(null);
      setTick((t) => t + 1);
      onCreated();
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : String(err), ok: false });
    } finally {
      setBusy(false);
    }
  }

  async function remove(p: Profile) {
    if (!window.confirm(`Apagar a voz "${p.name}"? Não dá para desfazer.`)) return;
    try {
      await api(`/api/settings/voices/${encodeURIComponent(p.id)}`, { method: "DELETE" });
      setTick((t) => t + 1);
      onCreated();
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : String(err), ok: false });
    }
  }

  return (
    <Card title="Clonar voz (VoiceStudio)">
      <form onSubmit={submit} className="grid gap-3">
        <p className="text-xs text-muted">
          Envie 5–20 s de fala limpa, sem música, de uma só pessoa. Use só a sua voz ou a de alguém que autorizou.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="vname" label="Nome da voz">
            <input id="vname" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
          </Field>
          <Field id="vfile" label="Gravação (áudio ou vídeo)">
            <input id="vfile" type="file" required accept="audio/*,video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="w-full text-xs text-muted file:mr-2 file:rounded file:border-0 file:bg-panel-2 file:px-2 file:py-1 file:text-fg" />
          </Field>
        </div>
        <Field id="vtext" label="O que é dito na gravação (opcional, melhora a clonagem)">
          <textarea id="vtext" rows={2} maxLength={1000} value={refText} onChange={(e) => setRefText(e.target.value)} className={INPUT} />
        </Field>
        <fieldset className="grid gap-1 text-sm">
          <legend className="mb-1 text-xs text-muted">Consentimento (obrigatório)</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="basis" required checked={basis === "own_voice"} onChange={() => setBasis("own_voice")} className="accent-rec" />
            Esta é a minha própria voz
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="basis" checked={basis === "speaker_permission"} onChange={() => setBasis("speaker_permission")} className="accent-rec" />
            Tenho autorização do dono desta voz
          </label>
        </fieldset>
        {msg && <p role="status" className={`text-sm ${msg.ok ? "text-ok" : "text-bad"}`}>{msg.text}</p>}
        <div className="flex justify-end">
          <Button type="submit" disabled={busy || !file || !basis || !name.trim()}>{busy ? "Clonando…" : "Clonar voz"}</Button>
        </div>
      </form>
      {!!profiles?.length && (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {profiles.map((p) => (
            <li key={p.id} className="flex items-center justify-between py-2 text-sm">
              <span>{p.name}</span>
              <button onClick={() => remove(p)} className="text-xs text-muted hover:text-bad">Apagar</button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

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
