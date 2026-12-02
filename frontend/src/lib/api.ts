declare global {
  interface Window {
    clyp?: { apiBase: string };
  }
}

export function apiBase(): string {
  if (typeof window !== "undefined" && window.clyp?.apiBase) return window.clyp.apiBase;
  return process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const { supabase } = await import("./supabase");
  const { data } = await (await supabase()).auth.getSession().catch(() => ({ data: { session: null } }));
  const headers: Record<string, string> = { ...(init?.headers as Record<string, string>) };
  if (typeof init?.body === "string") headers["Content-Type"] = "application/json"; // FormData define o próprio
  if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;

  const res = await fetch(`${apiBase()}${path}`, { ...init, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(typeof body.detail === "string" ? body.detail : `HTTP ${res.status}`);
  }
  return (res.status === 204 ? undefined : res.json()) as Promise<T>;
}

/** Baixa um arquivo autenticado e devolve um object URL para <img>/<audio>/<video> (que não mandam Bearer). */
export async function apiBlobUrl(path: string): Promise<string> {
  const { supabase } = await import("./supabase");
  const { data } = await (await supabase()).auth.getSession();
  const res = await fetch(`${apiBase()}${path}`, {
    headers: data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {},
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return URL.createObjectURL(await res.blob());
}

export const fileUrl = (projectId: string, f: { folder: string; name: string }) =>
  `/api/projects/${projectId}/files/${f.folder}/${encodeURIComponent(f.name)}`;

const blobCache = new Map<string, Promise<string>>();
/** Como apiBlobUrl, mas reaproveita o mesmo arquivo entre componentes (miniaturas da timeline). */
export function cachedBlobUrl(path: string): Promise<string> {
  let p = blobCache.get(path);
  if (!p) {
    p = apiBlobUrl(path);
    p.catch(() => blobCache.delete(path));
    blobCache.set(path, p);
  }
  return p;
}

export type Motion = "zoom_in" | "zoom_out" | "pan_left" | "pan_right" | "none";

export type Scene = {
  id: string;
  narration: string;
  visual_prompt: string;
  min_duration: number;
  motion: Motion;
  image: string | null;
  audio: string | null;
  audio_duration: number | null;
};

export type Timeline = {
  version: number;
  title: string;
  request: string;
  language: string;
  voice: string | null;
  transition: "fade" | "none";
  transition_duration: number;
  music: string | null;
  music_volume: number;
  narration_volume: number;
  subtitles: boolean;
  scenes: Scene[];
  render: string | null;
  total_duration?: number;
};

export type RunState = {
  kind: string;
  job_id: string;
  status: "running" | "succeeded" | "failed" | "cancelled";
  step: string;
  progress: number;
  error: string | null;
  logs: { ts: string; level: string; message: string }[];
};

export const sceneDuration = (s: Scene) => Math.max(s.min_duration, (s.audio_duration ?? 0) + 0.5);

export type Project = {
  id: string;
  name: string;
  description: string | null;
  aspect_ratio: "16:9" | "9:16" | "1:1" | "4:5";
  created_at: string;
  updated_at: string;
};

export type FileInfo = { name: string; folder: string; kind: string; size: number; modified: string };

export type Job = {
  id: string;
  kind: string;
  status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
  progress: number;
  error: string | null;
  machine_id: string | null;
  project_id: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
};

export type ServiceStatus = {
  name: string;
  status: "online" | "offline" | "not_configured";
  url: string | null;
  detail: string;
};

export type Hardware = {
  os: string;
  cpu: string;
  cpu_threads: number;
  ram_gb: number;
  gpus: { name: string; vram_total_mb: number; vram_used_mb: number; driver: string }[];
  profile: "gpu" | "cpu";
};

export type EngineResult = { ok: boolean; output: string };
