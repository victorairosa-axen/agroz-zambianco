/** Consultas das telas CAPAL (Financeiro › CAPAL e Produção › Grãos CAPAL).
 *  Usuário logado; só leitura. Regras puras em `@/lib/capal/consulta`. */

import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "@/lib/db.server";
import { listarContas } from "@/lib/capal.server";
import { TIPOS_POSICAO, type TipoPosicao } from "@/lib/capal/lote";
import {
  PREFIXO_CONTA,
  buscaSegura,
  cruzarRomaneios,
  dataOuNulo,
  hojeBrasil,
  janelaDaSafra,
  listaMatriculas,
  matriculaDaConta,
  ordenarExtrato,
  resumirExtrato,
  sequenciaDaRef,
  somarDias,
  ultimaPosicao,
  type LinhaExtratoTela,
} from "@/lib/capal/consulta";

const LIMITE_LINHAS_TELA = 5000;

function erroDb(contexto: string, error: { message: string } | null): void {
  if (error) throw new ApiError(500, `${contexto}: ${error.message}`);
}

/** Faixa de matrículas: situação, saldo da conta movimento e a pagar em 30 dias. */
export async function statusCapal(sb: SupabaseClient) {
  const { contas, chave_configurada } = await listarContas(sb);
  const hoje = hojeBrasil();
  const { data: titulos, error } = await sb
    .from("titulos_financeiros")
    .select("matricula_origem, data_vencimento, valor_pendente")
    .eq("tipo", "pagar")
    .like("chave", "capal|%")
    .in("situacao", ["pendente", "parcial"])
    .lte("data_vencimento", somarDias(hoje, 30))
    .limit(LIMITE_LINHAS_TELA);
  erroDb("Títulos CAPAL", error);

  const resumo = await Promise.all(
    contas.map(async (c) => {
      const { data: ult, error: e } = await sb
        .from("extrato_lancamentos")
        .select("data, ref_externa, saldo_informado")
        .eq("conta_id", `${PREFIXO_CONTA}${c.matricula}`)
        .not("saldo_informado", "is", null)
        .order("data", { ascending: false })
        .limit(60);
      erroDb("Saldo da matrícula", e);
      const ultimoDia = ult?.[0]?.data as string | undefined;
      const ultimo = (ult ?? [])
        .filter((x) => x.data === ultimoDia)
        .sort((a, b) => sequenciaDaRef(b.ref_externa) - sequenciaDaRef(a.ref_externa))[0];
      const meus = (titulos ?? []).filter((t) => t.matricula_origem === c.matricula);
      const soma = (antes: boolean) =>
        Math.round(
          meus
            .filter((t) => t.data_vencimento < hoje === antes)
            .reduce((s, t) => s + Number(t.valor_pendente ?? 0), 0) * 100,
        ) / 100;
      return {
        ...c,
        saldo: ultimo ? Number(ultimo.saldo_informado) : null,
        saldo_em: ultimoDia ?? null,
        a_pagar_30d: soma(false),
        vencido: soma(true),
      };
    }),
  );
  return { hoje, chave_configurada, contas: resumo };
}

export async function extratoCapal(sb: SupabaseClient, q: URLSearchParams) {
  const matriculas = listaMatriculas(q.get("matriculas"));
  const inicio = dataOuNulo(q.get("inicio"));
  const fim = dataOuNulo(q.get("fim"));
  const busca = buscaSegura(q.get("busca"));
  let consulta = sb
    .from("extrato_lancamentos")
    .select(
      "id, conta_id, data, historico, observacao, tipo, valor, saldo_informado, categoria, ref_externa",
    )
    .like("conta_id", `${PREFIXO_CONTA}%`)
    .order("data")
    .limit(LIMITE_LINHAS_TELA);
  if (matriculas.length)
    consulta = consulta.in(
      "conta_id",
      matriculas.map((m) => `${PREFIXO_CONTA}${m}`),
    );
  if (inicio) consulta = consulta.gte("data", inicio);
  if (fim) consulta = consulta.lte("data", fim);
  if (busca) consulta = consulta.or(`historico.ilike.%${busca}%,observacao.ilike.%${busca}%`);
  const { data, error } = await consulta;
  erroDb("Extrato CAPAL", error);
  const linhas = ordenarExtrato((data ?? []) as (LinhaExtratoTela & Record<string, unknown>)[]).map(
    (l) => ({ ...l, matricula: matriculaDaConta(l.conta_id) }),
  );
  return {
    linhas,
    limite_atingido: linhas.length >= LIMITE_LINHAS_TELA,
    // com busca a sequência fica incompleta: a conferência do saldo só vale sem busca
    resumo: busca ? [] : resumirExtrato(linhas),
  };
}

export async function titulosCapal(sb: SupabaseClient, q: URLSearchParams) {
  const matriculas = listaMatriculas(q.get("matriculas"));
  const inicio = dataOuNulo(q.get("inicio"));
  const fim = dataOuNulo(q.get("fim"));
  const busca = buscaSegura(q.get("busca"));
  const situacoes = (q.get("situacao") ?? "")
    .split(",")
    .filter((s) => ["pendente", "parcial", "quitado", "cancelado"].includes(s));
  let consulta = sb
    .from("titulos_financeiros")
    .select(
      "id, chave, matricula_origem, documento, descricao, data_emissao, data_vencimento, valor_titulo, valor_pago, valor_pendente, situacao, status_original",
    )
    .eq("tipo", "pagar")
    .like("chave", "capal|%")
    .order("data_vencimento")
    .limit(LIMITE_LINHAS_TELA);
  if (matriculas.length) consulta = consulta.in("matricula_origem", matriculas);
  if (situacoes.length) consulta = consulta.in("situacao", situacoes);
  if (inicio) consulta = consulta.gte("data_vencimento", inicio);
  if (fim) consulta = consulta.lte("data_vencimento", fim);
  if (busca) consulta = consulta.or(`documento.ilike.%${busca}%,descricao.ilike.%${busca}%`);
  const { data, error } = await consulta;
  erroDb("Títulos CAPAL", error);

  // previsto no quadro mensal (capal_matriculas) × títulos do mês: só informativo
  const ref = inicio ?? hojeBrasil();
  const ano = Number(ref.slice(0, 4));
  const mes = Number(ref.slice(5, 7));
  let prev = sb.from("capal_matriculas").select("matricula, valor").eq("ano", ano).eq("mes", mes);
  if (matriculas.length) prev = prev.in("matricula", matriculas);
  const { data: previsto, error: e2 } = await prev;
  erroDb("Quadro mensal CAPAL", e2);
  const linhas = data ?? [];
  const doMes = linhas.filter((t) => String(t.data_vencimento).slice(0, 7) === ref.slice(0, 7));
  return {
    hoje: hojeBrasil(),
    linhas,
    limite_atingido: linhas.length >= LIMITE_LINHAS_TELA,
    previsto_mes: {
      ano,
      mes,
      previsto: (previsto ?? []).reduce((s, p) => s + Number(p.valor ?? 0), 0),
      titulos: doMes.reduce((s, t) => s + Number(t.valor_titulo ?? 0), 0),
    },
  };
}

export async function coletasCapal(sb: SupabaseClient, q: URLSearchParams) {
  const matriculas = listaMatriculas(q.get("matriculas"));
  let consulta = sb
    .from("capal_coletas")
    .select(
      "id, matricula, status, iniciada_em, concluida_em, periodo_inicio, periodo_fim, tipos, erros_por_tipo, erro, resumo",
    )
    .order("iniciada_em", { ascending: false })
    .limit(30);
  if (matriculas.length) consulta = consulta.in("matricula", matriculas);
  const { data, error } = await consulta;
  erroDb("Coletas CAPAL", error);
  return { coletas: data ?? [] };
}

const TIPOS_DO_DIA = ["saldos", "saldo_graos", "vendas_futuras"];

export async function posicoesCapal(sb: SupabaseClient, q: URLSearchParams) {
  const tipo = q.get("tipo") ?? "";
  if (!TIPOS_POSICAO.includes(tipo as TipoPosicao))
    throw new ApiError(422, "Tipo de posição inválido");
  const matriculas = listaMatriculas(q.get("matriculas"));
  const inicio = dataOuNulo(q.get("inicio"));
  const fim = dataOuNulo(q.get("fim"));
  const doDia = TIPOS_DO_DIA.includes(tipo);
  let consulta = sb
    .from("capal_posicoes")
    .select(
      "id, matricula, tipo, data_referencia, chave, ordem, numero, produto, safra, quantidade, unidade, valor, dados",
    )
    .eq("tipo", tipo)
    .order("data_referencia", { ascending: false })
    .order("ordem")
    .limit(LIMITE_LINHAS_TELA);
  if (matriculas.length) consulta = consulta.in("matricula", matriculas);
  if (!doDia && inicio) consulta = consulta.gte("data_referencia", inicio);
  if (!doDia && fim) consulta = consulta.lte("data_referencia", fim);
  const { data, error } = await consulta;
  erroDb("Posições CAPAL", error);
  const linhas = (data ?? []) as { matricula: string; data_referencia: string }[];
  return { tipo, linhas: doDia ? ultimaPosicao(linhas) : linhas };
}

/** Romaneios da CAPAL na janela da safra, cruzados com a Coleta pelo número. */
export async function romaneiosCapal(sb: SupabaseClient, q: URLSearchParams) {
  const safraId = q.get("safra_id");
  if (!safraId) throw new ApiError(422, "Informe a safra");
  const [safraRes, coletaRes] = await Promise.all([
    sb
      .from("producao_safras")
      .select("id, codigo, ano_inicio, ano_fim")
      .eq("id", safraId)
      .maybeSingle(),
    sb
      .from("producao_colheita")
      .select("romaneio, data, peso_liquido")
      .eq("producao_safra_id", safraId)
      .limit(LIMITE_LINHAS_TELA),
  ]);
  erroDb("Safra", safraRes.error);
  erroDb("Coleta da safra", coletaRes.error);
  const safra = safraRes.data;
  if (!safra) throw new ApiError(404, "Safra não encontrada");
  const coleta = (coletaRes.data ?? []) as {
    romaneio: string | null;
    data: string;
    peso_liquido: number;
  }[];
  const janela = janelaDaSafra(
    coleta.map((c) => c.data),
    { ano_inicio: safra.ano_inicio as number | null, ano_fim: safra.ano_fim as number | null },
  );
  if (!janela) return { janela: null, linhas: [], so_na_coleta: 0 };
  const matriculas = listaMatriculas(q.get("matriculas"));
  let consulta = sb
    .from("capal_posicoes")
    .select(
      "id, matricula, data_referencia, numero, produto, safra, quantidade, unidade, valor, dados",
    )
    .eq("tipo", "romaneios")
    .gte("data_referencia", janela.inicio)
    .lte("data_referencia", janela.fim)
    .order("data_referencia")
    .limit(LIMITE_LINHAS_TELA);
  if (matriculas.length) consulta = consulta.in("matricula", matriculas);
  const { data, error } = await consulta;
  erroDb("Romaneios CAPAL", error);
  const capal = (data ?? []) as { numero: string | null; quantidade: number | null }[];
  return { janela, ...cruzarRomaneios(capal, coleta) };
}
