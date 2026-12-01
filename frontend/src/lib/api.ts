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
  const res = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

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
