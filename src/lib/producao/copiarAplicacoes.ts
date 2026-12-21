// Copiar aplicações de outra gleba (Produção › Orçamento e preparo).
//
// Sem JSX e sem banco de propósito: aqui só se decide o que vai para a rota de
// lote que já existe (`POST /producao/aplicacoes/lote`). A rota grava no fim da
// gleba de destino e recalcula dose/alq, preço/ha e totais pela área DELA.

import { vencimentoParaCopiar, type UltimosVencimentos } from "./vencimentos";

/** Colunas copiadas da origem. A data da aplicação fica de fora (em branco); o
 *  vencimento não é copiado, e sim sugerido (ver `vencimentoParaCopiar`). */
export const CAMPOS_COPIADOS = [
  "aplicacao",
  "ingrediente_ativo",
  "nome_comercial",
  "preco",
  "unidade_medida",
  "dose_ha",
  "empresa",
] as const;

/** Uma aplicação da gleba de origem, só com o que a cópia usa. */
export interface AplicacaoOrigem {
  id: string;
  gleba_id: string;
  aplicacao: number | null;
  ingrediente_ativo: string | null;
  nome_comercial: string | null;
  preco: string | number | null;
  unidade_medida: string | null;
  dose_ha: string | number | null;
  empresa: string | null;
  data_aplicacao?: string | null;
  vencimento?: string | null;
}

export interface GlebaResumo {
  id: string;
  codigo: string;
  qtd_aplicacoes?: number;
}

const n = (v: unknown): number => Number(v ?? 0) || 0;
const texto = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim() : null;

/** Glebas que podem servir de origem: todas menos o destino, só as que têm
 *  aplicação lançada, em ordem de código. */
export function glebasDeOrigem<G extends GlebaResumo>(glebas: G[], destinoId: string): G[] {
  return glebas
    .filter((g) => g.id !== destinoId && (g.qtd_aplicacoes ?? 1) > 0)
    .sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
}

/** Aplicações da gleba de origem, na ordem em que aparecem lá. */
export function aplicacoesDaGleba<A extends AplicacaoOrigem>(
  aplicacoes: A[],
  glebaId: string,
): A[] {
  return aplicacoes.filter((a) => a.gleba_id === glebaId);
}

/** Corpo da rota de lote: as aplicações marcadas, na ordem da origem, apontando
 *  para a gleba de destino. Sem data, sem id e sem os campos calculados (a rota
 *  recalcula pela área do destino). O vencimento é o último do mesmo produto e
 *  fornecedor na safra de destino, o mesmo que a prévia mostra. */
export function linhasParaCopiar(
  aplicacoes: AplicacaoOrigem[],
  marcadas: ReadonlySet<string>,
  destinoId: string,
  vencimentos: { ultimos: UltimosVencimentos | undefined; mesmaSafra: boolean },
): Record<string, unknown>[] {
  const linhas: Record<string, unknown>[] = [];
  for (const a of aplicacoes) {
    if (!marcadas.has(a.id)) continue;
    if (a.gleba_id === destinoId) {
      // copiar a gleba nela mesma só duplicaria os lançamentos
      throw new Error("A gleba de origem é a mesma do destino.");
    }
    linhas.push({
      gleba_id: destinoId,
      aplicacao: a.aplicacao ?? null,
      ingrediente_ativo: texto(a.ingrediente_ativo),
      nome_comercial: texto(a.nome_comercial),
      preco: n(a.preco),
      unidade_medida: texto(a.unidade_medida),
      dose_ha: n(a.dose_ha),
      empresa: texto(a.empresa),
      vencimento: vencimentoParaCopiar(a, vencimentos.ultimos, vencimentos.mesmaSafra),
    });
  }
  return linhas;
}

/** Total de uma aplicação na gleba de destino: preço × dose × área (a mesma
 *  conta da rota, só para a prévia). */
export function totalNoDestino(a: Pick<AplicacaoOrigem, "preco" | "dose_ha">, areaHa: unknown) {
  return Math.round(n(a.preco) * n(a.dose_ha) * n(areaHa) * 100) / 100;
}

/** Soma das marcadas na gleba de destino. */
export function somaNoDestino(
  aplicacoes: AplicacaoOrigem[],
  marcadas: ReadonlySet<string>,
  areaHa: unknown,
): number {
  const soma = aplicacoes
    .filter((a) => marcadas.has(a.id))
    .reduce((t, a) => t + n(a.preco) * n(a.dose_ha) * n(areaHa), 0);
  return Math.round(soma * 100) / 100;
}

/** Marca ou desmarca uma aplicação (devolve um conjunto novo). */
export function alternar(marcadas: ReadonlySet<string>, id: string): Set<string> {
  const novo = new Set(marcadas);
  if (novo.has(id)) novo.delete(id);
  else novo.add(id);
  return novo;
}

/** Caixa do cabeçalho: marca todas, ou desmarca todas se já estão todas marcadas. */
export function alternarTodas(
  aplicacoes: Pick<AplicacaoOrigem, "id">[],
  marcadas: ReadonlySet<string>,
): Set<string> {
  const todas = aplicacoes.length > 0 && aplicacoes.every((a) => marcadas.has(a.id));
  return todas ? new Set() : new Set(aplicacoes.map((a) => a.id));
}

/** Texto do botão de confirmar. */
export function rotuloCopiar(qtd: number): string {
  if (qtd === 0) return "Marque o que copiar";
  return qtd === 1 ? "Copiar 1 aplicação" : `Copiar ${qtd} aplicações`;
}
