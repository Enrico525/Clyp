"use client";

import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { Button } from "./ui";

const AuthContext = createContext<Session | null>(null);
export const useSession = () => useContext(AuthContext);

export async function signOut() {
  await (await supabase()).auth.signOut();
}

/** Mostra o login até existir sessão; depois renderiza o app. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    supabase()
      .then((sb) => {
        sb.auth.getSession().then(({ data }) => setSession(data.session));
        unsub = sb.auth.onAuthStateChange((_e, s) => setSession(s)).data.subscription.unsubscribe;
      })
      .catch((e) => setError(`Backend inacessível: ${e.message}`));
    return () => unsub?.();
  }, []);

  if (error) return <Centered><p role="alert" className="text-sm text-bad">{error}</p></Centered>;
  if (session === undefined) return <Centered><p className="text-sm text-muted">Carregando…</p></Centered>;
  if (!session) return <Login />;
  return <AuthContext.Provider value={session}>{children}</AuthContext.Provider>;
}

function Centered({ children }: { children: ReactNode }) {
  return <div className="flex min-h-screen w-full items-center justify-center px-4">{children}</div>;
}

function Login() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const sb = await supabase();
    const { data, error } =
      mode === "signin"
        ? await sb.auth.signInWithPassword({ email, password })
        : await sb.auth.signUp({ email, password });
    setBusy(false);
    if (error) return setMsg({ text: error.message, ok: false });
    if (mode === "signup" && !data.session)
      setMsg({ text: "Conta criada. Confirme pelo link enviado ao seu email e depois entre.", ok: true });
  }

  return (
    <Centered>
      <form onSubmit={submit} className="w-full max-w-sm rounded-lg border border-line bg-panel p-6">
        <div className="mb-6 flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-rec shadow-[0_0_12px] shadow-rec/60" aria-hidden />
          <span className="text-lg font-semibold tracking-tight">Clyp</span>
        </div>
        <h1 className="mb-4 text-xl font-semibold">{mode === "signin" ? "Entrar" : "Criar conta"}</h1>
        <label className="mb-1 block text-xs text-muted" htmlFor="email">Email</label>
        <input
          id="email" type="email" required autoComplete="email" value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mb-3 w-full rounded-md border border-line bg-panel-2 px-3 py-2 text-sm"
        />
        <label className="mb-1 block text-xs text-muted" htmlFor="password">Senha</label>
        <input
          id="password" type="password" required minLength={8} value={password}
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          onChange={(e) => setPassword(e.target.value)}
          className="mb-4 w-full rounded-md border border-line bg-panel-2 px-3 py-2 text-sm"
        />
        {msg && <p role="status" className={`mb-3 text-sm ${msg.ok ? "text-ok" : "text-bad"}`}>{msg.text}</p>}
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Aguarde…" : mode === "signin" ? "Entrar" : "Criar conta"}
        </Button>
        <button
          type="button"
          onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMsg(null); }}
          className="mt-4 w-full text-center text-sm text-muted hover:text-fg"
        >
          {mode === "signin" ? "Não tem conta? Criar conta" : "Já tem conta? Entrar"}
        </button>
      </form>
    </Centered>
  );
}
