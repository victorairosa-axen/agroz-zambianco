// Zambianco Agro - Financeiro
// Edge Function: financeiro-api
// API de leitura consolidada para o frontend (dashboard) e verificação de
// conexão do sistema.
//
// GET /financeiro-api/health              -> status da API e do banco
// GET /financeiro-api/resumo?inicio&fim   -> KPIs, fluxo mensal, categorias, saldos

import { createClient } from "npm:@supabase/supabase-js@2";
import { exigirUsuarioAtivo } from "../_shared/acesso.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "GET") return json({ erro: "Método não permitido" }, 405);

  // só usuário logado com perfil ativo (antes a chave pública bastava)
  const negado = await exigirUsuarioAtivo(req, CORS);
  if (negado) return negado;

  const url = new URL(req.url);
  const rota = url.pathname.split("/").filter(Boolean).pop() ?? "";

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  if (rota === "health" || rota === "financeiro-api") {
    const { error } = await supabase
      .from("categorias_financeiras").select("id", { count: "exact", head: true });
    return json({
      ok: !error,
      servico: "financeiro-api",
      banco: error ? `erro: ${error.message}` : "conectado",
      timestamp: new Date().toISOString(),
    }, error ? 500 : 200);
  }

  if (rota === "resumo") {
    const inicio = url.searchParams.get("inicio");
    const fim = url.searchParams.get("fim");

    let lancQuery = supabase
      .from("lancamentos_financeiros")
      .select("tipo, valor, status, data_competencia")
      .neq("status", "cancelado");
    if (inicio) lancQuery = lancQuery.gte("data_competencia", inicio);
    if (fim) lancQuery = lancQuery.lte("data_competencia", fim);

    const [lanc, fluxo, categorias, saldos, notas] = await Promise.all([
      lancQuery,
      supabase.from("vw_fluxo_mensal").select("*"),
      supabase.from("vw_resumo_categorias").select("*"),
      supabase.from("vw_saldo_contas").select("*"),
      supabase.from("notas_fiscais").select("status", { count: "exact", head: true })
        .eq("status", "recebida"),
    ]);

    if (lanc.error) return json({ erro: lanc.error.message }, 500);

    const rows = lanc.data ?? [];
    const soma = (tipo: string, status?: string) =>
      rows
        .filter((r) => r.tipo === tipo && (!status || r.status === status))
        .reduce((acc, r) => acc + Number(r.valor), 0);

    return json({
      ok: true,
      periodo: { inicio, fim },
      kpis: {
        receitas: soma("receita"),
        despesas: soma("despesa"),
        resultado: soma("receita") - soma("despesa"),
        a_receber: soma("receita", "pendente"),
        a_pagar: soma("despesa", "pendente"),
        notas_pendentes: notas.count ?? 0,
      },
      fluxo_mensal: fluxo.data ?? [],
      categorias: categorias.data ?? [],
      saldos_contas: saldos.data ?? [],
    });
  }

  return json({ erro: `Rota desconhecida: ${rota}` }, 404);
});
