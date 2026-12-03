/** Login nas rotas de API (somente servidor).
 *
 * Toda rota `/api/*` exige o token de sessão do Supabase Auth (cabeçalho
 * `Authorization: Bearer <jwt>`), conferido pelo middleware de `src/start.ts`.
 * As exceções são as rotas de ingestão dos coletores, que conferem um token
 * próprio (`NFE_SYNC_TOKEN`, `CAPAL_SYNC_TOKEN`). */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ApiError, chaveAnon, jwtDaRequisicao, supabaseUrl } from "@/lib/db.server";

export { motivoDaRecusa, papelPermite, rotaExigeLogin, segredosBatem } from "@/lib/auth/regras";

export type Papel = "admin" | "gestor" | "operador";

export interface Usuario {
  id: string;
  email: string;
  nome: string;
  papel: Papel;
}

// Cache curto para não consultar o Auth e o perfil a cada chamada da mesma tela.
const CACHE_MS = 60_000;
const cache = new Map<string, { usuario: Usuario; ate: number }>();

function clienteDoUsuario(token: string): SupabaseClient {
  return createClient(supabaseUrl(), chaveAnon(), {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function usuarioDoToken(token: string): Promise<Usuario> {
  const agora = Date.now();
  const emCache = cache.get(token);
  if (emCache && emCache.ate > agora) return emCache.usuario;

  const sb = clienteDoUsuario(token);
  // token malformado faz getClaims lançar em vez de devolver erro: também é 401 (R4)
  const claims = await sb.auth.getClaims(token).catch(() => null);
  const sub = claims?.data?.claims?.sub;
  if (!claims || claims.error || !sub)
    throw new ApiError(401, "Sessão inválida ou expirada: entre de novo");

  const perfil = await sb
    .from("perfis")
    .select("id,email,nome,papel,ativo")
    .eq("id", sub)
    .maybeSingle();
  if (perfil.error) throw new ApiError(500, perfil.error.message);
  if (!perfil.data || !perfil.data.ativo)
    throw new ApiError(403, "Usuário sem acesso ativo ao sistema");

  const usuario: Usuario = {
    id: perfil.data.id as string,
    email: perfil.data.email as string,
    nome: perfil.data.nome as string,
    papel: perfil.data.papel as Papel,
  };
  if (cache.size > 500) cache.clear();
  cache.set(token, { usuario, ate: agora + CACHE_MS });
  return usuario;
}

export async function exigirUsuario(request: Request): Promise<Usuario> {
  const token = jwtDaRequisicao(request);
  if (!token) throw new ApiError(401, "Entre no sistema para continuar");
  return usuarioDoToken(token);
}

export async function exigirPapel(request: Request, papeis: Papel[]): Promise<Usuario> {
  const usuario = await exigirUsuario(request);
  if (!papeis.includes(usuario.papel))
    throw new ApiError(403, `Ação permitida só para: ${papeis.join(", ")}`);
  return usuario;
}
