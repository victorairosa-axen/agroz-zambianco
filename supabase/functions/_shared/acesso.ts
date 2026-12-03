// Zambianco Agro - acesso das Edge Functions (revisão de 2026-12-03, achado 5).
//
// As funções usam a service role e passavam por cima do login e do RLS: a chave
// pública bastava para chamá-las. Agora exigem a sessão de um usuário com perfil
// ATIVO (o mesmo critério das rotas /api do app). A chave pública sozinha não é
// sessão de usuário: getUser recusa.

import { createClient } from "npm:@supabase/supabase-js@2";

function negar(status: number, erro: string, cors: Record<string, string>): Response {
  return new Response(JSON.stringify({ erro }), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

/** null quando o usuário pode seguir; senão, a resposta de recusa (401/403/503). */
export async function exigirUsuarioAtivo(
  req: Request,
  cors: Record<string, string>,
): Promise<Response | null> {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return negar(401, "Entre no sistema para continuar", cors);
  const url = Deno.env.get("SUPABASE_URL");
  const chave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !chave) return negar(503, "Função sem configuração de acesso", cors);
  const sb = createClient(url, chave, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) return negar(401, "Sessão inválida ou expirada", cors);
  const { data: perfil, error: ePerfil } = await sb
    .from("perfis")
    .select("ativo")
    .eq("id", data.user.id)
    .maybeSingle();
  if (ePerfil) return negar(503, "Não foi possível conferir o acesso", cors);
  if (!perfil?.ativo) return negar(403, "Usuário sem acesso ativo ao sistema", cors);
  return null;
}
