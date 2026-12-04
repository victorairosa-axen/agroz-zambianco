// Regras puras da paginação de tabelas (testadas sem DOM). O componente é `Paginacao.tsx`.

export const TAMANHOS_PAGINA = [10, 25, 50] as const;
export const TAMANHO_PADRAO = 25;

export type Ordem = { coluna: string; asc: boolean };
export type EstadoPaginacao = { pagina: number; tamanho: number; ordem: Ordem };

/** Total de páginas (no mínimo 1, para a tabela vazia ainda mostrar "página 1 de 1"). */
export function totalPaginas(total: number, tamanho: number): number {
  return Math.max(1, Math.ceil(Math.max(0, total) / Math.max(1, tamanho)));
}

/** "x–y de N": primeira e última linha da página (1-based). Página vazia: de = ate = 0. */
export function faixaDaPagina(
  pagina: number,
  tamanho: number,
  total: number,
): { de: number; ate: number } {
  if (total <= 0) return { de: 0, ate: 0 };
  const p = Math.min(Math.max(1, pagina), totalPaginas(total, tamanho));
  return { de: (p - 1) * tamanho + 1, ate: Math.min(total, p * tamanho) };
}

/** Intervalo para o `.range(de, ate)` do supabase-js (0-based e inclusivo). */
export function intervaloDaPagina(pagina: number, tamanho: number): [number, number] {
  const de = (Math.max(1, pagina) - 1) * tamanho;
  return [de, de + tamanho - 1];
}

/**
 * Números de página com reticências: sempre a primeira e a última, a atual e `vizinhos` de cada lado.
 * Uma reticência só aparece quando esconde 2 ou mais páginas (senão mostra o número).
 */
export function paginasVisiveis(
  atual: number,
  total: number,
  vizinhos = 1,
): (number | "reticencias")[] {
  if (total <= 1) return [1];
  const a = Math.min(Math.max(1, atual), total);
  const ini = Math.max(2, a - vizinhos);
  const fim = Math.min(total - 1, a + vizinhos);
  const saida: (number | "reticencias")[] = [1];
  if (ini === 3) saida.push(2);
  else if (ini > 3) saida.push("reticencias");
  for (let p = ini; p <= fim; p++) saida.push(p);
  if (fim === total - 2) saida.push(total - 1);
  else if (fim < total - 2) saida.push("reticencias");
  saida.push(total);
  return saida;
}

/**
 * Lê página, tamanho e ordenação da URL (`pagina`, `tam`, `ordem=coluna.asc|desc`).
 * Valores inválidos ou colunas fora da lista caem no padrão.
 */
export function lerPaginacao(
  params: URLSearchParams,
  padrao: { ordem: Ordem; colunas: readonly string[]; tamanho?: number },
): EstadoPaginacao {
  const pagina = Number(params.get("pagina"));
  const tamanho = Number(params.get("tam"));
  const [coluna, sentido] = (params.get("ordem") ?? "").split(".");
  const ordemValida =
    coluna && padrao.colunas.includes(coluna) && (sentido === "asc" || sentido === "desc");
  return {
    pagina: Number.isInteger(pagina) && pagina >= 1 ? pagina : 1,
    tamanho: (TAMANHOS_PAGINA as readonly number[]).includes(tamanho)
      ? tamanho
      : (padrao.tamanho ?? TAMANHO_PADRAO),
    ordem: ordemValida ? { coluna: coluna!, asc: sentido === "asc" } : padrao.ordem,
  };
}

/** Clique no cabeçalho: mesma coluna inverte o sentido; coluna nova começa no sentido padrão dela. */
export function alternarOrdem(atual: Ordem, coluna: string, ascPadrao = false): Ordem {
  return atual.coluna === coluna ? { coluna, asc: !atual.asc } : { coluna, asc: ascPadrao };
}

/**
 * Escreve a mudança na URL preservando os outros parâmetros (filtros, aba). Página 1, tamanho padrão
 * e ordem padrão saem da URL para ela ficar curta. Trocar tamanho ou ordem volta para a página 1.
 */
export function escreverPaginacao(
  params: URLSearchParams,
  mudanca: Partial<EstadoPaginacao>,
  padrao: { ordem: Ordem; tamanho?: number },
): URLSearchParams {
  const p = new URLSearchParams(params);
  const voltar = mudanca.tamanho !== undefined || mudanca.ordem !== undefined;
  const pagina = voltar ? 1 : mudanca.pagina;
  if (pagina !== undefined) {
    if (pagina > 1) p.set("pagina", String(pagina));
    else p.delete("pagina");
  }
  if (mudanca.tamanho !== undefined) {
    if (mudanca.tamanho === (padrao.tamanho ?? TAMANHO_PADRAO)) p.delete("tam");
    else p.set("tam", String(mudanca.tamanho));
  }
  if (mudanca.ordem !== undefined) {
    const o = mudanca.ordem;
    if (o.coluna === padrao.ordem.coluna && o.asc === padrao.ordem.asc) p.delete("ordem");
    else p.set("ordem", `${o.coluna}.${o.asc ? "asc" : "desc"}`);
  }
  return p;
}
