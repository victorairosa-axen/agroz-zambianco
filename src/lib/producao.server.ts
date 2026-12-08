/** Lógica de servidor do módulo de Produção (somente servidor).
 *
 *  Porte da Edge Function producao-api do repositório original
 *  (zambianco-agro-az) para as rotas de servidor do TanStack Start:
 *  payload consolidado da safra, cronograma, integração com o contas a
 *  pagar do Financeiro e a derivação de doses usada pelas gravações. */

import { SupabaseClient } from "@supabase/supabase-js";
import { ApiError, apagarConferido, json, ok } from "@/lib/db.server";
import {
  TODOS_PRODUTORES,
  cronogramaDeAplicacoes,
  glebasComProdutor,
  passaFiltroProdutor,
  recortarPorProdutor,
  type Produtor,
} from "@/lib/producao/produtores";
import { montarReferencias, type LinhaAplicacao } from "@/lib/producao/sugestoes";

export const MESES_PROD = [
  "JAN",
  "FEV",
  "MAR",
  "ABR",
  "MAI",
  "JUN",
  "JUL",
  "AGO",
  "SET",
  "OUT",
  "NOV",
  "DEZ",
];

const n = (v: unknown): number => Number(v ?? 0) || 0;

const PAGINA = 1000; // teto de linhas por resposta da API REST (db-max-rows)

/** Lê uma consulta inteira, página a página.
 *
 *  A API REST corta a resposta em 1.000 linhas mesmo com `limit` maior — sem
 *  paginar, uma safra com mais de mil aplicações perderia lançamentos em
 *  silêncio (e o custo por gleba sairia menor do que é). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function todas(construir: () => any): Promise<Record<string, unknown>[]> {
  const linhas: Record<string, unknown>[] = [];
  for (;;) {
    const { data } = await construir().range(linhas.length, linhas.length + PAGINA - 1);
    const pagina = data ?? [];
    linhas.push(...pagina);
    if (pagina.length < PAGINA) return linhas;
  }
}

const arred = (v: number, casas: number) => {
  const f = 10 ** casas;
  return Math.round(v * f) / f;
};

/** Dose/alq, preço/há, preço/alq e totais a partir de preço × dose × área.
 *
 *  Mesma conta do backend original e da planilha: as gravações daqui têm de
 *  produzir exatamente os mesmos números. */
export function derivarDoses(
  dados: Record<string, unknown>,
  areaHa: number,
  areaAlq: number,
): Record<string, unknown> {
  // há por alqueire: o da própria gleba, ou o alqueire paulista quando falta área
  const haPorAlq = areaHa && areaAlq ? areaHa / areaAlq : 2.42;
  const precoHa = n(dados["preco"]) * n(dados["dose_ha"]);
  const custo = arred(precoHa * areaHa, 4);
  return {
    ...dados,
    dose_alq: arred(n(dados["dose_ha"]) * haPorAlq, 5),
    preco_ha: arred(precoHa, 5),
    preco_alq: arred(precoHa * haPorAlq, 5),
    total_ha: custo,
    total_alq: custo,
  };
}

/** Próximo valor de `ordem` dentro do agrupador (gleba ou safra). */
export async function proximaOrdem(
  client: SupabaseClient,
  tabela: string,
  campo: string,
  valor: string,
) {
  const { data } = await client
    .from(tabela)
    .select("ordem")
    .eq(campo, valor)
    .order("ordem", { ascending: false })
    .limit(1);
  return data?.length ? (data[0]!.ordem as number) + 1 : 0;
}

/** Gleba de um código dentro da safra — vínculo do romaneio com o talhão. */
export async function glebaPorCodigo(client: SupabaseClient, safraId: string, codigo: unknown) {
  if (!codigo) return null;
  const { data } = await client
    .from("producao_glebas")
    .select("id,imovel,cultivar")
    .eq("producao_safra_id", safraId)
    .eq("codigo", String(codigo).trim().toUpperCase())
    .maybeSingle();
  return data;
}

/** Preenche gleba_id e, quando o romaneio não trouxe, imóvel e cultivar. */
export async function vincularGleba(
  client: SupabaseClient,
  dados: Record<string, unknown>,
  safraId: string,
) {
  const gleba = await glebaPorCodigo(client, safraId, dados["gleba_codigo"]);
  if (!gleba) return dados;
  dados["gleba_id"] = gleba.id;
  for (const campo of ["imovel", "cultivar"] as const) {
    if (!dados[campo]) dados[campo] = gleba[campo];
  }
  return dados;
}

/** Aplicação pronta para gravar: deriva os cálculos a partir da área da gleba. */
export async function aplicacaoComDerivados(
  client: SupabaseClient,
  dados: Record<string, unknown>,
) {
  const { data: gleba } = await client
    .from("producao_glebas")
    .select("area_ha,area_alq")
    .eq("id", dados["gleba_id"] as string)
    .maybeSingle();
  if (!gleba) return null;
  return derivarDoses(dados, n(gleba.area_ha), n(gleba.area_alq));
}

/** Recalcula o custo dos insumos de uma gleba após mudança de área. */
export async function recalcularCustosGleba(
  client: SupabaseClient,
  glebaId: string,
  areaHa: number,
) {
  const aplicacoes = await todas(() =>
    client.from("producao_aplicacoes").select("id,preco_ha").eq("gleba_id", glebaId),
  );
  for (const a of aplicacoes) {
    const total = arred(n(a["preco_ha"]) * areaHa, 4);
    await client
      .from("producao_aplicacoes")
      .update({ total_ha: total, total_alq: total })
      .eq("id", a["id"] as string);
  }
}

// ---------- produtor de cada gleba ----------

/** Produtores cadastrados e o dono de cada gleba da safra.
 *
 *  Antes da migration `produtores` ser aplicada, a tabela e a coluna não
 *  existem: as consultas voltam com erro e a tela segue sem produtor (sem o
 *  filtro), em vez de quebrar. */
export async function produtoresDaSafra(client: SupabaseClient, safraId: string) {
  const [{ data: produtores, error: e1 }, { data: donos, error: e2 }] = await Promise.all([
    client.from("produtores").select("id,nome,matricula_capal").order("nome"),
    client.from("producao_glebas").select("id,produtor_id").eq("producao_safra_id", safraId),
  ]);
  if (e1 || e2) return { produtores: [] as Produtor[], donos: [] };
  return {
    produtores: (produtores ?? []) as Produtor[],
    donos: (donos ?? []) as { id: string; produtor_id: string | null }[],
  };
}

// ---------- payload consolidado da tela ----------

export async function dadosSafra(
  client: SupabaseClient,
  safraId: string,
  filtroProdutor: string = TODOS_PRODUTORES,
): Promise<Response> {
  const { data: safraView } = await client
    .from("vw_producao_safras")
    .select("*")
    .eq("id", safraId)
    .maybeSingle();
  if (!safraView) throw new ApiError(404, "Safra não encontrada");

  const [{ data: glebasView }, { produtores, donos }] = await Promise.all([
    client.from("vw_producao_glebas").select("*").eq("producao_safra_id", safraId).order("ordem"),
    produtoresDaSafra(client, safraId),
  ]);
  const todasGlebas = glebasComProdutor(glebasView ?? [], donos, produtores);
  const ids = todasGlebas.map((g) => g.id);

  // a API REST limita o tamanho do filtro `in`; as glebas vão em blocos
  const aplicacoesSafra: Record<string, unknown>[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const bloco = ids.slice(i, i + 100);
    aplicacoesSafra.push(
      ...(await todas(() =>
        client
          .from("producao_aplicacoes")
          .select("*")
          .in("gleba_id", bloco)
          .order("gleba_id")
          .order("aplicacao")
          .order("ordem"),
      )),
    );
  }

  const [produtividadeSafra, cronogramaView, colheitaSafra, { data: frete }] = await Promise.all([
    todas(() =>
      client.from("vw_producao_produtividade").select("*").eq("producao_safra_id", safraId),
    ),
    todas(() =>
      client
        .from("vw_producao_cronograma")
        .select("*")
        .eq("producao_safra_id", safraId)
        .order("vencimento"),
    ),
    todas(() =>
      client
        .from("producao_colheita")
        .select("*")
        .eq("producao_safra_id", safraId)
        .order("data")
        .order("viagem"),
    ),
    client
      .from("producao_frete")
      .select("*")
      .eq("producao_safra_id", safraId)
      .order("valor_total", { ascending: false }),
  ]);

  // filtro por produtor: tudo o que vem abaixo (totais, por imóvel, insumos,
  // fornecedores, passadas, cronograma) sai só das glebas dele
  const { safra, glebas, aplicacoes, produtividade, colheita, cronograma } = recortarPorProdutor(
    {
      safra: safraView,
      glebas: todasGlebas,
      aplicacoes: aplicacoesSafra,
      produtividade: produtividadeSafra,
      colheita: colheitaSafra,
      cronograma: cronogramaView,
    },
    filtroProdutor,
  );

  // ---- agregações (mesma lógica do backend original) ----

  const porInsumo: Record<
    string,
    { ingrediente_ativo: string; valor: number; itens: number; produtos: Set<string> }
  > = {};
  const porFornecedor: Record<
    string,
    { empresa: string; valor: number; itens: number; pago: number }
  > = {};
  const porPassada: Record<number, { aplicacao: number; valor: number; itens: number }> = {};

  for (const a of aplicacoes) {
    const valor = n(a["total_ha"]);

    const ia = (a["ingrediente_ativo"] as string) || "SEM CLASSIFICAÇÃO";
    const item = (porInsumo[ia] ??= {
      ingrediente_ativo: ia,
      valor: 0,
      itens: 0,
      produtos: new Set(),
    });
    item.valor += valor;
    item.itens += 1;
    if (a["nome_comercial"]) item.produtos.add(a["nome_comercial"] as string);

    const emp = (a["empresa"] as string) || "SEM FORNECEDOR";
    const f = (porFornecedor[emp] ??= { empresa: emp, valor: 0, itens: 0, pago: 0 });
    f.valor += valor;
    f.itens += 1;
    if (a["status"] === "pago") f.pago += valor;

    const p = Number(a["aplicacao"] ?? 0);
    const passada = (porPassada[p] ??= { aplicacao: p, valor: 0, itens: 0 });
    passada.valor += valor;
    passada.itens += 1;
  }

  const porImovel: Record<
    string,
    { imovel: string; area_ha: number; custo_total: number; glebas: number; kg_colhidos: number }
  > = {};
  for (const g of glebas) {
    const imovel = g["imovel"] as string;
    const im = (porImovel[imovel] ??= {
      imovel,
      area_ha: 0,
      custo_total: 0,
      glebas: 0,
      kg_colhidos: 0,
    });
    im.area_ha += n(g["area_ha"]);
    im.custo_total += n(g["custo_total"]);
    im.glebas += 1;
  }
  for (const p of produtividade) {
    const im = porImovel[p["imovel"] as string];
    if (im) im.kg_colhidos += n(p["kg_colhidos"]);
  }

  const anos: Record<number, number[]> = {};
  for (const c of cronograma) {
    const linha = (anos[c["ano"] as number] ??= new Array(12).fill(0)) as number[];
    linha[(c["mes"] as number) - 1] = (linha[(c["mes"] as number) - 1] ?? 0) + n(c["valor"]);
  }

  return json({
    safra,
    meses: MESES_PROD,
    glebas,
    aplicacoes,
    produtividade,
    colheita,
    frete: frete ?? [],
    cronograma,
    cronograma_matriz: Object.entries(anos)
      .map(([ano, meses]) => ({ ano: Number(ano), meses, total: meses.reduce((a, b) => a + b, 0) }))
      .sort((a, b) => a.ano - b.ano),
    por_insumo: Object.values(porInsumo)
      .map((i) => ({ ...i, produtos: [...i.produtos].sort() }))
      .sort((a, b) => b.valor - a.valor),
    por_fornecedor: Object.values(porFornecedor).sort((a, b) => b.valor - a.valor),
    por_passada: Object.values(porPassada).sort((a, b) => a.aplicacao - b.aplicacao),
    por_imovel: Object.values(porImovel).sort((a, b) => b.custo_total - a.custo_total),
    produtores,
    produtor_filtro: filtroProdutor,
  });
}

// ---------- cronograma e integração com o financeiro ----------

/** Cronograma só das glebas de um produtor (ou das sem produtor): a view
 *  `vw_producao_cronograma` soma a safra inteira, então a conta é refeita a
 *  partir das aplicações dessas glebas. */
async function cronogramaDoProdutor(client: SupabaseClient, safraId: string, filtro: string) {
  const { donos } = await produtoresDaSafra(client, safraId);
  const ids = donos.filter((d) => passaFiltroProdutor(d.produtor_id, filtro)).map((d) => d.id);
  const aplicacoes: Record<string, unknown>[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const bloco = ids.slice(i, i + 100);
    aplicacoes.push(
      ...(await todas(() =>
        client
          .from("producao_aplicacoes")
          .select("gleba_id,vencimento,empresa,total_ha,status")
          .in("gleba_id", bloco)
          .order("id"),
      )),
    );
  }
  return cronogramaDeAplicacoes(safraId, aplicacoes);
}

export async function cronogramaSafra(
  client: SupabaseClient,
  safraId: string,
  ano: number | null,
  filtroProdutor: string = TODOS_PRODUTORES,
): Promise<Response> {
  const data =
    filtroProdutor === TODOS_PRODUTORES
      ? await todas(() => {
          const q = client
            .from("vw_producao_cronograma")
            .select("*")
            .eq("producao_safra_id", safraId);
          return (ano ? q.eq("ano", ano) : q).order("vencimento");
        })
      : ((await cronogramaDoProdutor(client, safraId, filtroProdutor)).filter(
          (c) => !ano || c.ano === ano,
        ) as unknown as Record<string, unknown>[]);

  const anos: Record<number, number[]> = {};
  for (const c of data) {
    const linha = (anos[c["ano"] as number] ??= new Array(12).fill(0)) as number[];
    linha[(c["mes"] as number) - 1] = (linha[(c["mes"] as number) - 1] ?? 0) + n(c["valor"]);
  }

  return json({
    meses: MESES_PROD,
    vencimentos: data,
    matriz: Object.entries(anos)
      .map(([a, meses]) => ({ ano: Number(a), meses, total: meses.reduce((x, y) => x + y, 0) }))
      .sort((a, b) => a.ano - b.ano),
    total: data.reduce((a, c) => a + n(c["valor"]), 0),
  });
}

export async function integrarFinanceiro(
  client: SupabaseClient,
  safraId: string,
  corpo: Record<string, unknown>,
): Promise<Response> {
  const ano = Number(corpo["ano"]);
  const grupo = String(corpo["grupo"] ?? "PRODUÇÃO").toUpperCase();
  const substituir = corpo["substituir"] !== false;

  const { data: safra } = await client
    .from("producao_safras")
    .select("codigo")
    .eq("id", safraId)
    .maybeSingle();
  if (!safra) throw new ApiError(404, "Safra não encontrada");

  const { data: linhas } = await client
    .from("vw_producao_cronograma")
    .select("mes,valor")
    .eq("producao_safra_id", safraId)
    .eq("ano", ano);
  if (!linhas?.length) {
    throw new ApiError(422, `A safra ${safra.codigo} não tem vencimentos em ${ano}.`);
  }

  const meses = new Array(12).fill(0);
  for (const linha of linhas) meses[linha.mes - 1] = (meses[linha.mes - 1] ?? 0) + n(linha.valor);

  // R12: a previsão antiga sai (com conferência); se não
  // sair, recusa antes de inserir, para não ficar em dobro
  if (substituir) {
    await apagarConferido(client, "contas_pagar_previsao", { ano, grupo }, "a previsão antiga");
  }
  ok(
    await client.from("contas_pagar_previsao").insert(
      meses.map((v, i) => ({
        ano,
        grupo,
        natureza: "PRODUÇÃO",
        mes: i + 1,
        valor: Math.round(v * 100) / 100,
      })),
    ),
  );

  return json({
    safra: safra.codigo,
    ano,
    grupo,
    meses: meses.map((v) => Math.round(v * 100) / 100),
    total: Math.round(meses.reduce((a, b) => a + b, 0) * 100) / 100,
  });
}

/** Referência do autocompletar da grade de aplicações: valores distintos já
 *  lançados em producao_aplicacoes (todas as safras) e o último uso de cada
 *  produto. Só leitura, com o token de quem pediu (RLS vale); a tela carrega
 *  uma vez ao abrir a aba e filtra no navegador. */
export async function referenciasAplicacoes(client: SupabaseClient): Promise<Response> {
  const linhas: LinhaAplicacao[] = [];
  for (;;) {
    const pagina = ok(
      await client
        .from("producao_aplicacoes")
        .select(
          "nome_comercial,ingrediente_ativo,unidade_medida,empresa,preco,data_aplicacao,created_at",
        )
        .order("id")
        .range(linhas.length, linhas.length + PAGINA - 1),
    ) as LinhaAplicacao[];
    linhas.push(...pagina);
    if (pagina.length < PAGINA) break;
  }
  return json(montarReferencias(linhas));
}
