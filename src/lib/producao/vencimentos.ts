// Vencimento sugerido para uma aplicação (Produção › Orçamento e preparo).
//
// Sem JSX e sem banco: recebe as aplicações da safra de destino (a safra inteira,
// sem o filtro de produtor) e responde "qual foi o último vencimento lançado para
// este produto, deste fornecedor?". Usado ao copiar de outra gleba e ao escolher
// o produto na grade.

import { dataUtil, maisRecentePrimeiro, normalizar } from "./sugestoes";

export interface LinhaVencimento {
  nome_comercial?: string | null;
  empresa?: string | null;
  vencimento?: string | null;
  data_aplicacao?: string | null;
  created_at?: string | null;
}

/** produto + fornecedor (normalizados) → aaaa-mm-dd do último vencimento */
export type UltimosVencimentos = ReadonlyMap<string, string>;

/** Sem produto ou sem fornecedor não há com o que comparar: devolve null. */
function chaveDe(produto: string | null | undefined, empresa: string | null | undefined) {
  const p = normalizar(produto);
  const e = normalizar(empresa);
  return p && e ? `${p}|${e}` : null;
}

/** Último vencimento de cada produto + fornecedor. "Último" é o da data de
 *  aplicação mais recente; no empate, o do lançamento mais recente. */
export function ultimosVencimentos(aplicacoes: LinhaVencimento[]): UltimosVencimentos {
  const mapa = new Map<string, string>();
  for (const a of maisRecentePrimeiro(aplicacoes)) {
    const chave = chaveDe(a.nome_comercial, a.empresa);
    const vencimento = dataUtil(a.vencimento);
    if (chave && vencimento && !mapa.has(chave)) mapa.set(chave, vencimento);
  }
  return mapa;
}

export function ultimoVencimento(
  ultimos: UltimosVencimentos | undefined,
  produto: string | null | undefined,
  empresa: string | null | undefined,
): string | null {
  const chave = chaveDe(produto, empresa);
  return (chave && ultimos?.get(chave)) || null;
}

/** Vencimento que a cópia leva: o último da safra de destino; sem ele, o da
 *  linha de origem, só quando ela é da mesma safra; senão, em branco. */
export function vencimentoParaCopiar(
  origem: LinhaVencimento,
  ultimos: UltimosVencimentos | undefined,
  mesmaSafra: boolean,
): string | null {
  return (
    ultimoVencimento(ultimos, origem.nome_comercial, origem.empresa) ??
    (mesmaSafra ? dataUtil(origem.vencimento) : null)
  );
}
