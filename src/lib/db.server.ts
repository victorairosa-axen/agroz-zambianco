/** Cliente Supabase e helpers das rotas de API (somente servidor).
 *
 * Substitui o backend FastAPI: as rotas de servidor do TanStack Start
 * consultam o Supabase diretamente. Usa SUPABASE_SERVICE_ROLE_KEY quando
 * configurada; caso contrário cai na chave anon (RLS liberado para a API). */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL_PADRAO = "https://nlohzfcaybxxtcdknevm.supabase.co";
// Chave pública (anon) — RLS controla o acesso.
const SUPABASE_ANON_PADRAO =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5sb2h6ZmNheWJ4eHRjZGtuZXZtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY1MDgwODksImV4cCI6MjEwMjA4NDA4OX0.a7_26eefMpqX6a71mkd5FPCYQTZbgsrz7v3a9TVlX40";

let _client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!_client) {
    const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
      ?.env;
    const url = env?.["SUPABASE_URL"] || SUPABASE_URL_PADRAO;
    const key =
      env?.["SUPABASE_SERVICE_ROLE_KEY"] || env?.["SUPABASE_ANON_KEY"] || SUPABASE_ANON_PADRAO;
    _client = createClient(url, key, { auth: { persistSession: false } });
  }
  return _client;
}

let _admin: SupabaseClient | null = null;

/** Cliente com a service role — necessário para gestão de usuários (auth.admin).
 *  Lança 503 com instrução clara quando a chave não está configurada. */
export function getSupabaseAdmin(): SupabaseClient {
  if (!_admin) {
    const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
      ?.env;
    // SUPABASE_SERVICE_ROLE_KEY é injetada pela integração nativa do Lovable;
    // SERVICE_ROLE_KEY é o nome alternativo para secrets manuais (o prefixo
    // SUPABASE_ é reservado no Lovable).
    const key = env?.["SUPABASE_SERVICE_ROLE_KEY"] || env?.["SERVICE_ROLE_KEY"];
    if (!key) {
      throw new ApiError(
        503,
        "Gestão de usuários requer a service role do Supabase no servidor: configure o secret SERVICE_ROLE_KEY",
      );
    }
    const url = env?.["SUPABASE_URL"] || SUPABASE_URL_PADRAO;
    _admin = createClient(url, key, { auth: { persistSession: false } });
  }
  return _admin;
}

/** URL pública do Supabase em uso (para montar links de storage). */
export function supabaseUrl(): string {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  return env?.["SUPABASE_URL"] || SUPABASE_URL_PADRAO;
}

export function anthropicApiKey(): string | undefined {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  return env?.["ANTHROPIC_API_KEY"];
}

// ---------- helpers de resposta no formato do backend antigo ----------

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public detail: string,
  ) {
    super(detail);
  }
}

/** Executa um handler capturando erros no formato { detail } do FastAPI. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ApiError) return json({ detail: e.detail }, e.status);
    console.error(e);
    return json({ detail: e instanceof Error ? e.message : "Erro interno do servidor" }, 500);
  }
}

/** Lança ApiError se a resposta do Supabase tiver erro.
 *  Para listas, o Supabase só retorna data=null junto com erro, então o
 *  retorno é tratado como não-nulo (maybeSingle continua checado no chamador). */
export function ok<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new ApiError(500, result.error.message);
  return result.data as NonNullable<T>;
}

export function query(request: Request): URLSearchParams {
  return new URL(request.url).searchParams;
}

/** Lê o corpo JSON da requisição. */
export async function body<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new ApiError(400, "Corpo JSON inválido");
  }
}
