import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { apiBase } from "./api";

let client: Promise<SupabaseClient> | null = null;

// URL e chave pública vêm do backend: um único lugar de configuração para o app inteiro.
export function supabase(): Promise<SupabaseClient> {
  client ??= fetch(`${apiBase()}/api/config`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((c: { supabase_url: string; supabase_anon_key: string }) =>
      createClient(c.supabase_url, c.supabase_anon_key, { auth: { persistSession: true, autoRefreshToken: true } }),
    )
    .catch((e) => {
      client = null; // permite tentar de novo quando o backend subir
      throw e;
    });
  return client;
}
