// Vencimento sugerido para uma aplicação (Produção › Orçamento e preparo).
//
// Sem JSX e sem banco: recebe as aplicações da safra de destino (a safra inteira,
// sem o filtro de produtor) e responde "qual foi o último vencimento lançado para
// este produto, deste fornecedor?". Usado ao copiar de outra gleba e ao escolher
// o produto na grade.

import { formatDataBR } from "@/lib/utils";
import type { Dependente } from "./marcas";
import { dataUtil, maisRecentePrimeiro, normalizar, origemDoUso } from "./sugestoes";

export interface LinhaVencimento {
  nome_comercial?: string | null;
  empresa?: string | null;
  vencimento?: string | null;
  data_aplicacao?: string | null;
  created_at?: string | null;
}

/** Um vencimento já lançado e a linha de onde saiu. Datas em aaaa-mm-dd. */
export interface VencimentoUsado {
  vencimento: string;
  empresa: string | null;
  /** data da aplicação; sem ela a tela diz "sem data" */
  data: string | null;
}

/** produto + fornecedor (normalizados) → último vencimento */
export type UltimosVencimentos = ReadonlyMap<string, VencimentoUsado>;

/** Sem produto ou sem fornecedor não há com o que comparar: devolve null. */
function chaveDe(produto: string | null | undefined, empresa: string | null | undefined) {
  const p = normalizar(produto);
  const e = normalizar(empresa);
  return p && e ? `${p}|${e}` : null;
}

/** Último vencimento de cada produto + fornecedor. "Último" é o da data de
 *  aplicação mais recente; no empate, o do lançamento mais recente. */
export function ultimosVencimentos(aplicacoes: LinhaVencimento[]): UltimosVencimentos {
  const mapa = new Map<string, VencimentoUsado>();
  for (const a of maisRecentePrimeiro(aplicacoes)) {
    const chave = chaveDe(a.nome_comercial, a.empresa);
    const vencimento = dataUtil(a.vencimento);
    if (chave && vencimento && !mapa.has(chave))
      mapa.set(chave, {
        vencimento,
        empresa: a.empresa?.trim() || null,
        data: dataUtil(a.data_aplicacao),
      });
  }
  return mapa;
}

export function ultimoVencimento(
  ultimos: UltimosVencimentos | undefined,
  produto: string | null | undefined,
  empresa: string | null | undefined,
): VencimentoUsado | null {
  const chave = chaveDe(produto, empresa);
  return (chave && ultimos?.get(chave)) || null;
}

/** Vencimento que a cópia sugere: o último da safra de destino; sem ele, o da
 *  linha de origem, só quando ela é da mesma safra; senão, nenhum. */
export function vencimentoParaCopiar(
  origem: LinhaVencimento,
  ultimos: UltimosVencimentos | undefined,
  mesmaSafra: boolean,
): VencimentoUsado | null {
  const ultimo = ultimoVencimento(ultimos, origem.nome_comercial, origem.empresa);
  if (ultimo || !mesmaSafra) return ultimo;
  const vencimento = dataUtil(origem.vencimento);
  if (!vencimento) return null;
  return {
    vencimento,
    empresa: origem.empresa?.trim() || null,
    data: dataUtil(origem.data_aplicacao),
  };
}

/** Aviso curto do vencimento que ficou para trás. */
export const avisoVencimento = (vencimento: string | null | undefined, hoje: string) =>
  vencimento && vencimento < hoje ? "já passou" : undefined;

/** Vencimento como célula sugerida da grade: acompanha o produto e o fornecedor da
 *  linha. Sem histórico na safra, fica vazio. */
export function vencimentoNaGrade(
  ultimos: UltimosVencimentos | undefined,
  hoje: string,
): Dependente {
  return {
    chave: "vencimento",
    de: ["nome_comercial", "empresa"],
    calcular: ({ nome_comercial, empresa }) => {
      const uso = ultimoVencimento(ultimos, nome_comercial, empresa);
      return {
        valor: uso ? formatDataBR(uso.vencimento) : "",
        origem: nome_comercial ?? "",
        detalhe: uso ? origemDoUso(uso) : undefined,
        aviso: avisoVencimento(uso?.vencimento, hoje),
      };
    },
  };
}
