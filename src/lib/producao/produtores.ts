/** Produtor dono de cada gleba e o recorte da safra por produtor.
 *
 *  Regra do cliente (08/12/2026): o número do talhão define o produtor; glebas
 *  com o mesmo número (32A, 32B, 32.C…) são da mesma pessoa. O vínculo fica em
 *  `producao_glebas.produtor_id` (tabela `produtores`), editável na tela.
 *
 *  Sem servidor nem React: o servidor usa para filtrar o payload da safra, a tela
 *  para montar o seletor, e os testes cobrem as contas. */

export const TODOS_PRODUTORES = "todos";
export const SEM_PRODUTOR = "sem";

export interface Produtor {
  id: string;
  nome: string;
  matricula_capal: string | null;
}

const n = (v: unknown): number => Number(v ?? 0) || 0;

/** Número do talhão no código da gleba: "32A" → "32", "3.B" → "3", "6" → "6". */
export function numeroDaGleba(codigo: unknown): string | null {
  const m = /^\s*0*(\d+)/.exec(String(codigo ?? ""));
  return m ? m[1]! : null;
}

/** Filtro vindo da URL: um id de produtor, "sem" ou, por padrão, "todos". */
export function normalizarFiltroProdutor(valor: unknown): string {
  const v = typeof valor === "string" ? valor.trim() : "";
  if (!v || v === TODOS_PRODUTORES) return TODOS_PRODUTORES;
  if (v === SEM_PRODUTOR) return SEM_PRODUTOR;
  // id de produtor é uuid; qualquer outra coisa não filtra nada por engano
  return /^[0-9a-f-]{36}$/i.test(v) ? v.toLowerCase() : TODOS_PRODUTORES;
}

export function passaFiltroProdutor(produtorId: string | null | undefined, filtro: string) {
  if (filtro === TODOS_PRODUTORES) return true;
  if (filtro === SEM_PRODUTOR) return !produtorId;
  return produtorId === filtro;
}

/** Junta à gleba (da view, que não traz a coluna nova) o produtor e o nome dele. */
export function glebasComProdutor<G extends { id: string }>(
  glebas: readonly G[],
  donos: readonly { id: string; produtor_id: string | null }[],
  produtores: readonly Produtor[],
): (G & { produtor_id: string | null; produtor_nome: string | null })[] {
  const dono = new Map(donos.map((d) => [d.id, d.produtor_id]));
  const nome = new Map(produtores.map((p) => [p.id, p.nome]));
  return glebas.map((g) => {
    const produtorId = dono.get(g.id) ?? null;
    return {
      ...g,
      produtor_id: produtorId,
      produtor_nome: produtorId ? (nome.get(produtorId) ?? null) : null,
    };
  });
}

/** Produtor pelo nome escrito na grade (seleção ou colagem do Excel).
 *  "" → null (tira o produtor); nome desconhecido → undefined. */
export function produtorIdPorNome(
  texto: string,
  produtores: readonly Produtor[],
): string | null | undefined {
  const t = texto.trim().toLocaleUpperCase("pt-BR");
  if (!t) return null;
  return produtores.find((p) => p.nome.trim().toLocaleUpperCase("pt-BR") === t)?.id;
}

export interface LinhaCronograma {
  producao_safra_id: string;
  vencimento: string;
  ano: number;
  mes: number;
  empresa: string;
  valor: number;
  itens: number;
  itens_pagos: number;
  valor_pago: number | null;
}

/** Mesma conta da view `vw_producao_cronograma`, a partir de aplicações já
 *  recortadas: soma por vencimento e fornecedor, só as que têm vencimento. */
export function cronogramaDeAplicacoes(
  safraId: string,
  aplicacoes: readonly Record<string, unknown>[],
): LinhaCronograma[] {
  const grupos = new Map<string, LinhaCronograma>();
  for (const a of aplicacoes) {
    const venc = typeof a["vencimento"] === "string" ? a["vencimento"].slice(0, 10) : null;
    if (!venc) continue;
    const empresa = (a["empresa"] as string | null) || "SEM FORNECEDOR";
    const chave = `${venc}|${empresa}`;
    const linha =
      grupos.get(chave) ??
      grupos
        .set(chave, {
          producao_safra_id: safraId,
          vencimento: venc,
          ano: Number(venc.slice(0, 4)),
          mes: Number(venc.slice(5, 7)),
          empresa,
          valor: 0,
          itens: 0,
          itens_pagos: 0,
          valor_pago: null,
        })
        .get(chave)!;
    const valor = n(a["total_ha"]);
    linha.valor += valor;
    linha.itens += 1;
    if (a["status"] === "pago") {
      linha.itens_pagos += 1;
      linha.valor_pago = (linha.valor_pago ?? 0) + valor;
    }
  }
  return [...grupos.values()].sort(
    (x, y) => x.vencimento.localeCompare(y.vencimento) || x.empresa.localeCompare(y.empresa),
  );
}

type Linha = Record<string, unknown>;

export interface PartesSafra {
  safra: Linha;
  glebas: (Linha & { id: string; produtor_id: string | null })[];
  aplicacoes: Linha[];
  produtividade: Linha[];
  colheita: Linha[];
  cronograma: Linha[];
}

/** Recorte da safra para um produtor (ou para as glebas sem produtor).
 *
 *  Com "todos" nada muda. Com filtro, ficam só as glebas dele, as aplicações e
 *  os romaneios dessas glebas, o cronograma refeito a partir dessas aplicações
 *  e os números do topo (área, custo, colheita) recalculados como na view
 *  `vw_producao_safras`. O frete é por caminhão, não por gleba: fica inteiro. */
export function recortarPorProdutor(partes: PartesSafra, filtro: string): PartesSafra {
  if (filtro === TODOS_PRODUTORES) return partes;

  const glebas = partes.glebas.filter((g) => passaFiltroProdutor(g.produtor_id, filtro));
  const ids = new Set(glebas.map((g) => g.id));
  const codigos = new Set(glebas.map((g) => String(g["codigo"] ?? "")));

  const aplicacoes = partes.aplicacoes.filter((a) => ids.has(a["gleba_id"] as string));
  const produtividade = partes.produtividade.filter((p) => ids.has(p["gleba_id"] as string));
  // como a view de produtividade: pelo id da gleba ou, sem id, pelo código
  const colheita = partes.colheita.filter((r) =>
    r["gleba_id"] ? ids.has(r["gleba_id"] as string) : codigos.has(String(r["gleba_codigo"] ?? "")),
  );

  const soma = (linhas: readonly Linha[], campo: string) =>
    linhas.reduce((t, l) => t + n(l[campo]), 0);
  const areaHa = soma(glebas, "area_ha");
  const areaAlq = soma(glebas, "area_alq");
  const custo = soma(glebas, "custo_total");
  const kg = soma(produtividade, "kg_colhidos");

  return {
    safra: {
      ...partes.safra,
      glebas: glebas.length,
      area_ha: areaHa,
      area_alq: areaAlq,
      custo_total: custo,
      custo_ha: areaHa > 0 ? custo / areaHa : 0,
      custo_alq: areaAlq > 0 ? custo / areaAlq : 0,
      kg_colhidos: kg,
      viagens: soma(produtividade, "viagens"),
      kg_por_ha: areaHa > 0 ? kg / areaHa : 0,
    },
    glebas,
    aplicacoes,
    produtividade,
    colheita,
    cronograma: cronogramaDeAplicacoes(
      String(partes.safra["id"] ?? ""),
      aplicacoes,
    ) as unknown as Linha[],
  };
}
