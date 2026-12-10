/** Frota, máquinas e custos operacionais (somente servidor).
 *
 * Registros operacionais (abastecimentos, manutenções, compras de combustível e
 * de insumos) refletem no Financeiro via lancamentos_financeiros — um único
 * lançamento por registro, amarrado por lancamento_financeiro_id e
 * ref_externa "frota:<recurso>:<id>" para evitar duplicidade. Compras de
 * insumos dão entrada no Estoque (estoque_insumos + movimentacoes_insumos). */

import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError, apagarConferido, ok } from "@/lib/db.server";

export type Recurso =
  | "abastecimentos"
  | "manutencoes"
  | "compras-combustivel"
  | "compras-insumos"
  | "despesas-veiculo";

export const TABELAS: Record<Recurso, string> = {
  abastecimentos: "abastecimentos",
  manutencoes: "manutencoes",
  "compras-combustivel": "compras_combustivel",
  "compras-insumos": "compras_insumos",
  "despesas-veiculo": "despesas_veiculos",
};

const CATEGORIA: Record<Recurso, string> = {
  abastecimentos: "Combustíveis e Lubrificantes",
  manutencoes: "Manutenção de Máquinas",
  "compras-combustivel": "Combustíveis e Lubrificantes",
  "compras-insumos": "Combustíveis e Lubrificantes",
  "despesas-veiculo": "Impostos e Taxas",
};

/** IPVA, seguro, licenciamento e outras despesas de documento do veículo. */
export const TIPOS_DESPESA_VEICULO = ["ipva", "seguro", "licenciamento", "outros"] as const;

const ROTULO_DESPESA_VEICULO: Record<string, string> = {
  ipva: "IPVA",
  seguro: "Seguro",
  licenciamento: "Licenciamento",
  outros: "Despesa de documento",
};

/** Categoria do Financeiro do registro. IPVA e licenciamento são tributo;
 *  seguro e outros não têm categoria própria e vão em "Outras Despesas". */
export function categoriaFinanceira(recurso: Recurso, reg: Record<string, unknown>) {
  if (recurso === "despesas-veiculo") {
    return reg["tipo"] === "ipva" || reg["tipo"] === "licenciamento"
      ? "Impostos e Taxas"
      : "Outras Despesas";
  }
  return CATEGORIA[recurso];
}

const CAMPOS: Record<Recurso, string[]> = {
  abastecimentos: [
    "maquina_id", "fazenda_id", "data", "combustivel", "origem", "fornecedor", "litros",
    "preco_litro", "km", "horimetro", "motorista", "observacoes",
  ],
  manutencoes: [
    "maquina_id", "fazenda_id", "data", "tipo", "descricao", "fornecedor", "pecas", "valor_pecas",
    "valor_mao_obra", "km", "horimetro", "anexo_url", "observacoes",
  ],
  "compras-combustivel": [
    "fazenda_id", "data", "combustivel", "fornecedor", "litros", "preco_litro", "documento",
    "observacoes",
  ],
  "compras-insumos": [
    "insumo_id", "fazenda_id", "maquina_id", "fornecedor", "data", "quantidade", "unidade_medida",
    "valor_unitario", "categoria", "observacoes",
  ],
  "despesas-veiculo": [
    "maquina_id", "fazenda_id", "tipo", "data", "vencimento", "fornecedor", "valor_total",
    "observacoes",
  ],
};

const NUMERICOS = new Set([
  "litros", "preco_litro", "km", "horimetro", "valor_pecas", "valor_mao_obra", "quantidade",
  "valor_unitario", "valor_total",
]);

export function isRecurso(r: string): r is Recurso {
  return r in TABELAS;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Filtra e normaliza o payload; calcula valor_total. */
export function normalizar(recurso: Recurso, raw: Record<string, unknown>, atual?: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const c of CAMPOS[recurso]) {
    if (!(c in raw)) continue;
    let v = raw[c];
    if (v === "") v = null;
    if (v != null && NUMERICOS.has(c)) {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0) throw new ApiError(422, `Valor inválido em ${c}`);
      v = n;
    }
    out[c] = v;
  }
  const m = { ...(atual ?? {}), ...out };
  const n = (k: string) => Number(m[k] ?? 0);
  if (recurso === "abastecimentos" || recurso === "compras-combustivel") {
    if (!(n("litros") > 0)) throw new ApiError(422, "Informe a quantidade de litros");
    out["valor_total"] = r2(n("litros") * n("preco_litro"));
  } else if (recurso === "manutencoes") {
    if (!m["descricao"]) throw new ApiError(422, "Informe a descrição do serviço");
    out["valor_total"] = r2(n("valor_pecas") + n("valor_mao_obra"));
  } else if (recurso === "despesas-veiculo") {
    // Valor é digitado (não há conta): só confere que é positivo e o tipo existe.
    if (!(n("valor_total") > 0)) throw new ApiError(422, "Informe o valor");
    if ("valor_total" in out) out["valor_total"] = r2(n("valor_total"));
    const tipo = m["tipo"] ?? "ipva";
    if (!(TIPOS_DESPESA_VEICULO as readonly unknown[]).includes(tipo)) {
      throw new ApiError(422, "Tipo inválido (use IPVA, seguro, licenciamento ou outros)");
    }
    if (!m["data"]) throw new ApiError(422, "Informe a data");
  } else {
    if (!(n("quantidade") > 0)) throw new ApiError(422, "Informe a quantidade");
    out["valor_total"] = r2(n("quantidade") * n("valor_unitario"));
  }
  if (
    (recurso === "abastecimentos" || recurso === "manutencoes" || recurso === "despesas-veiculo") &&
    !m["maquina_id"]
  ) {
    throw new ApiError(422, "Selecione a máquina/veículo");
  }
  if (recurso === "compras-insumos" && !m["insumo_id"]) throw new ApiError(422, "Selecione o insumo");
  return out;
}

/** Fazenda padrão = fazenda da máquina. */
export async function completarFazenda(sb: SupabaseClient, dados: Record<string, unknown>) {
  if (!dados["fazenda_id"] && dados["maquina_id"]) {
    const m = ok(await sb.from("maquinas").select("fazenda_id").eq("id", dados["maquina_id"] as string).maybeSingle());
    if (m?.fazenda_id) dados["fazenda_id"] = m["fazenda_id"];
  }
}

function descricaoFinanceira(recurso: Recurso, reg: Record<string, unknown>, extra: string) {
  switch (recurso) {
    case "abastecimentos":
      return `Abastecimento ${extra} — ${reg["litros"]} L ${reg["combustivel"] ?? ""}`.trim();
    case "manutencoes":
      return `Manutenção ${extra} — ${reg["descricao"]}`;
    case "compras-combustivel":
      return `Compra de ${reg["combustivel"] ?? "combustível"} — ${reg["litros"]} L${reg["fornecedor"] ? ` (${reg["fornecedor"]})` : ""}`;
    case "despesas-veiculo":
      return `${ROTULO_DESPESA_VEICULO[String(reg["tipo"] ?? "ipva")] ?? "Despesa de documento"} ${extra}`.trim();
    default:
      return `Compra de ${extra} — ${reg["quantidade"]} ${reg["unidade_medida"] ?? ""}`.trim();
  }
}

/** Abastecimento em tanque próprio não gera despesa (já veio da compra de combustível). */
function geraFinanceiro(recurso: Recurso, reg: Record<string, unknown>) {
  if (recurso === "abastecimentos" && reg["origem"] === "estoque_proprio") return false;
  return Number(reg["valor_total"] ?? 0) > 0;
}

/** Cria/atualiza/remove o lançamento financeiro vinculado ao registro. */
export async function sincronizarFinanceiro(
  sb: SupabaseClient,
  recurso: Recurso,
  reg: Record<string, unknown>,
) {
  const tabela = TABELAS[recurso];
  const lancId = reg["lancamento_financeiro_id"] as string | null;
  if (!geraFinanceiro(recurso, reg)) {
    if (lancId) {
      ok(await sb.from(tabela).update({ lancamento_financeiro_id: null }).eq("id", reg["id"] as string));
      // R12: apaga o lançamento e confere; se não sair, o vínculo volta e recusa
      try {
        await apagarConferido(
          sb,
          "lancamentos_financeiros",
          { id: lancId },
          "o lançamento financeiro",
        );
      } catch (e) {
        await sb
          .from(tabela)
          .update({ lancamento_financeiro_id: lancId })
          .eq("id", reg["id"] as string);
        throw e;
      }
    }
    return;
  }
  let extra = "";
  if (reg["maquina_id"]) {
    const m = ok(await sb.from("maquinas").select("nome").eq("id", reg["maquina_id"] as string).maybeSingle());
    extra = (m?.nome as string) ?? "";
  }
  if (recurso === "compras-insumos") {
    const i = ok(await sb.from("insumos").select("nome").eq("id", reg["insumo_id"] as string).maybeSingle());
    extra = (i?.nome as string) ?? "insumo";
  }
  const cat = ok(
    await sb
      .from("categorias_financeiras")
      .select("id")
      .eq("nome", categoriaFinanceira(recurso, reg))
      .limit(1),
  );
  const lanc = {
    descricao: descricaoFinanceira(recurso, reg, extra),
    tipo: "despesa",
    valor: Number(reg["valor_total"]),
    data_competencia: reg["data"],
    data_pagamento: reg["data"],
    status: "efetivado",
    categoria_id: cat[0]?.id ?? null,
    documento: (reg["documento"] as string) ?? null,
    observacoes: (reg["fornecedor"] as string) ? `Fornecedor: ${reg["fornecedor"]}` : null,
    origem: "manual",
    ref_externa: `frota:${recurso}:${reg["id"]}`,
  };
  if (lancId) {
    ok(await sb.from("lancamentos_financeiros").update(lanc).eq("id", lancId));
  } else {
    const rows = ok(await sb.from("lancamentos_financeiros").insert(lanc).select("id"));
    ok(await sb.from(tabela).update({ lancamento_financeiro_id: rows[0]!.id }).eq("id", reg["id"] as string));
  }
}

export async function removerFinanceiro(sb: SupabaseClient, reg: Record<string, unknown>) {
  if (reg["lancamento_financeiro_id"]) {
    ok(await sb.from("lancamentos_financeiros").delete().eq("id", reg["lancamento_financeiro_id"] as string));
  }
}

// ---------------- Estoque (compras de insumos) ----------------

/** Desfaz a entrada de estoque de uma compra. */
export async function estornarEstoque(sb: SupabaseClient, reg: Record<string, unknown>) {
  if (!reg["estoque_insumo_id"]) return;
  // R12: primeiro solta o vínculo e apaga a movimentação (com conferência);
  // só depois baixa a quantidade. Se apagar falhar, o vínculo
  // volta e nada mais muda.
  ok(await sb.from("compras_insumos").update({ estoque_insumo_id: null, movimentacao_id: null }).eq("id", reg["id"] as string));
  if (reg["movimentacao_id"]) {
    try {
      await apagarConferido(
        sb,
        "movimentacoes_insumos",
        { id: reg["movimentacao_id"] as string },
        "a movimentação de estoque",
      );
    } catch (e) {
      await sb
        .from("compras_insumos")
        .update({
          estoque_insumo_id: reg["estoque_insumo_id"],
          movimentacao_id: reg["movimentacao_id"],
        })
        .eq("id", reg["id"] as string);
      throw e;
    }
  }
  const est = ok(await sb.from("estoque_insumos").select("quantidade_estoque").eq("id", reg["estoque_insumo_id"] as string).maybeSingle());
  if (est) {
    ok(
      await sb
        .from("estoque_insumos")
        .update({ quantidade_estoque: Number(est.quantidade_estoque) - Number(reg["quantidade"]) })
        .eq("id", reg["estoque_insumo_id"] as string),
    );
  }
}

/** Entrada de estoque da compra (estoque geral da fazenda). */
export async function lancarEstoque(sb: SupabaseClient, reg: Record<string, unknown>) {
  if (!reg["fazenda_id"]) return;
  const achado = ok(
    await sb
      .from("estoque_insumos")
      .select("id, quantidade_estoque")
      .eq("fazenda_id", reg["fazenda_id"] as string)
      .eq("insumo_id", reg["insumo_id"] as string)
      .is("talhao_id", null)
      .limit(1),
  );
  let estoqueId: string;
  if (achado.length) {
    estoqueId = achado[0]!.id as string;
    ok(
      await sb
        .from("estoque_insumos")
        .update({ quantidade_estoque: Number(achado[0]!.quantidade_estoque) + Number(reg["quantidade"]) })
        .eq("id", estoqueId),
    );
  } else {
    const novo = ok(
      await sb
        .from("estoque_insumos")
        .insert({
          insumo_id: reg["insumo_id"],
          fazenda_id: reg["fazenda_id"],
          quantidade_estoque: Number(reg["quantidade"]),
          quantidade_orcada: 0,
          quantidade_consumida: 0,
        })
        .select("id"),
    );
    estoqueId = novo[0]!.id as string;
  }
  const mov = ok(
    await sb
      .from("movimentacoes_insumos")
      .insert({
        estoque_insumo_id: estoqueId,
        tipo: "entrada",
        quantidade: Number(reg["quantidade"]),
        valor_unitario: Number(reg["valor_unitario"]),
        valor_total: Number(reg["valor_total"]),
        data_movimentacao: reg["data"],
        obs: `Compra${reg["fornecedor"] ? ` — ${reg["fornecedor"]}` : ""}`,
      })
      .select("id"),
  );
  ok(
    await sb
      .from("compras_insumos")
      .update({ estoque_insumo_id: estoqueId, movimentacao_id: mov[0]!.id })
      .eq("id", reg["id"] as string),
  );
}

// ---------------- KM / horímetro ----------------

/** Registra leitura de KM (mesma regra de depreciação da rota registrar-km). */
export async function registrarKm(sb: SupabaseClient, maquinaId: string, km: number, data: string, obs: string | null) {
  const maquina = ok(await sb.from("maquinas").select("*").eq("id", maquinaId).maybeSingle());
  if (!maquina) throw new ApiError(404, "Máquina não encontrada");
  if (km <= Number(maquina["km_atual"])) return;
  ok(await sb.from("historico_km_maquinas").insert({ maquina_id: maquinaId, km_registrado: km, data_registro: data, obs }));
  const vi = Number(maquina["valor_inicial"]);
  const pct = Number(maquina["depreciacao_percentual"]);
  const intv = Number(maquina["depreciacao_intervalo_km"]);
  const valor = intv > 0 && pct > 0 ? vi * Math.pow(1 - pct / 100, km / intv) : vi;
  ok(await sb.from("maquinas").update({ km_atual: km, valor_atual: r2(valor) }).eq("id", maquinaId));
}

export async function registrarHorimetro(sb: SupabaseClient, maquinaId: string, h: number, data: string, obs: string | null, forcar = false) {
  const maquina = ok(await sb.from("maquinas").select("horimetro_atual").eq("id", maquinaId).maybeSingle());
  if (!maquina) throw new ApiError(404, "Máquina não encontrada");
  if (!forcar && h <= Number(maquina["horimetro_atual"])) return;
  ok(await sb.from("historico_horimetro_maquinas").insert({ maquina_id: maquinaId, horimetro: h, data_registro: data, obs }));
  if (h > Number(maquina["horimetro_atual"])) {
    ok(await sb.from("maquinas").update({ horimetro_atual: h }).eq("id", maquinaId));
  }
}

/** Leituras de KM/horímetro informadas no abastecimento/manutenção alimentam os históricos. */
export async function atualizarLeituras(sb: SupabaseClient, recurso: Recurso, reg: Record<string, unknown>) {
  if (!reg["maquina_id"] || (recurso !== "abastecimentos" && recurso !== "manutencoes")) return;
  const obs = recurso === "abastecimentos" ? "Leitura no abastecimento" : "Leitura na manutenção";
  if (reg["km"] != null) await registrarKm(sb, reg["maquina_id"] as string, Number(reg["km"]), reg["data"] as string, obs);
  if (reg["horimetro"] != null)
    await registrarHorimetro(sb, reg["maquina_id"] as string, Number(reg["horimetro"]), reg["data"] as string, obs);
}
