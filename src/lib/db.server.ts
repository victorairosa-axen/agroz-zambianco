/** Cliente Supabase e helpers das rotas de API (somente servidor).
 *
 * Substitui o backend FastAPI: as rotas de servidor do TanStack Start
 * consultam o Supabase diretamente. Usa SUPABASE_SERVICE_ROLE_KEY quando
 * configurada; caso contrário cai na chave anon (RLS liberado para a API). */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getRequest } from "@tanstack/react-start/server";

const SUPABASE_URL_PADRAO = "https://nlohzfcaybxxtcdknevm.supabase.co";
// Chave pública (anon) — RLS controla o acesso.
const SUPABASE_ANON_PADRAO =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5sb2h6ZmNheWJ4eHRjZGtuZXZtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY1MDgwODksImV4cCI6MjEwMjA4NDA4OX0.a7_26eefMpqX6a71mkd5FPCYQTZbgsrz7v3a9TVlX40";

let _client: SupabaseClient | null = null;
const _porRequisicao = new WeakMap<Request, SupabaseClient>();

/** Chave pública (anon) em uso no servidor. */
export function chaveAnon(): string {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  return env?.["SUPABASE_ANON_KEY"] || SUPABASE_ANON_PADRAO;
}

/** Token de sessão (JWT do Supabase Auth) enviado no cabeçalho Authorization. */
export function jwtDaRequisicao(request: Request): string | null {
  const bruto = request.headers.get("authorization") ?? "";
  const token = bruto.replace(/^Bearer\s+/i, "").trim();
  return token && token.split(".").length === 3 ? token : null;
}

/** Cliente das rotas de API.
 *
 * - Com SUPABASE_SERVICE_ROLE_KEY: cliente de serviço (o login já foi conferido
 *   pelo middleware de `src/start.ts`).
 * - Sem ela: cliente com a chave pública **e o token do usuário logado**, para
 *   o banco enxergar o papel `authenticated`. Assim as políticas de RLS podem
 *   deixar de liberar a chave pública sozinha sem quebrar o app.
 * - Fora de uma requisição com login (rotas com token próprio): chave pública. */
export function getSupabase(): SupabaseClient {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  const url = env?.["SUPABASE_URL"] || SUPABASE_URL_PADRAO;
  if (env?.["SUPABASE_SERVICE_ROLE_KEY"]) {
    _client ??= createClient(url, env["SUPABASE_SERVICE_ROLE_KEY"], {
      auth: { persistSession: false },
    });
    return _client;
  }
  let request: Request | undefined;
  try {
    request = getRequest();
  } catch {
    request = undefined;
  }
  const token = request ? jwtDaRequisicao(request) : null;
  if (!request || !token) {
    _client ??= createClient(url, chaveAnon(), { auth: { persistSession: false } });
    return _client;
  }
  let sb = _porRequisicao.get(request);
  if (!sb) {
    sb = createClient(url, chaveAnon(), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    _porRequisicao.set(request, sb);
  }
  return sb;
}

/** Cliente para rotas que se autenticam por token próprio (coletores): usa a
 *  service role quando configurada; senão, a chave pública (comportamento antigo). */
export function getSupabaseServidor(): SupabaseClient {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  const key = env?.["SUPABASE_SERVICE_ROLE_KEY"] || env?.["SERVICE_ROLE_KEY"];
  if (!key) return getSupabase();
  return getSupabaseAdmin();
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

/** Cliente da limpeza que uma gravação já autorizada faz por dentro (R12).
 *
 * Ex.: apagar a previsão antiga ao integrar de novo, o lançamento que deixou de
 * existir, a movimentação de estoque estornada. Pelo D8 o banco só deixa o
 * admin apagar, e com RLS um `delete` sem permissão apaga zero linhas **sem
 * erro**: o gestor duplicaria dado em silêncio. O middleware já conferiu o
 * login e o papel para a gravação, então a limpeza usa a service role.
 * Sem a service role no servidor, fica o cliente da rota, e `apagarConferido`
 * recusa em vez de seguir. */
export function clienteDeLimpeza(sb: SupabaseClient): SupabaseClient {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  return env?.["SUPABASE_SERVICE_ROLE_KEY"] || env?.["SERVICE_ROLE_KEY"] ? getSupabaseAdmin() : sb;
}

/** Apaga pelas colunas dadas e confere que nada ficou. Com RLS, apagar sem
 *  permissão não dá erro: sem esta conferência, o app seguiria em frente. */
export async function apagarConferido(
  sb: SupabaseClient,
  tabela: string,
  filtros: Record<string, string | number>,
  oQue: string,
): Promise<void> {
  let apagar = sb.from(tabela).delete();
  for (const [coluna, valor] of Object.entries(filtros)) apagar = apagar.eq(coluna, valor);
  ok(await apagar);
  let resto = sb.from(tabela).select("id").limit(1);
  for (const [coluna, valor] of Object.entries(filtros)) resto = resto.eq(coluna, valor);
  if (ok(await resto).length) {
    throw new ApiError(
      500,
      `Não foi possível apagar ${oQue}: o banco não deixou (falta a service role no servidor). Nada foi gravado.`,
    );
  }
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
