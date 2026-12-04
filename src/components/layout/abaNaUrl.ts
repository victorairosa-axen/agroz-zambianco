/**
 * Abas que abrem pelo endereço (`?aba=`), para o menu lateral levar direto a uma aba.
 * Só navegação de tela: nada muda nas chamadas à API.
 */

/** `validateSearch` das telas com abas: guarda `aba` só se vier como texto. */
export function abaDaBusca(search: Record<string, unknown>): { aba?: string } {
  return typeof search["aba"] === "string" ? { aba: search["aba"] } : {};
}

/** A aba pedida, se for uma das válidas; senão, a padrão. */
export function abaValida(pedida: string | undefined, validas: readonly string[], padrao: string) {
  return pedida !== undefined && validas.includes(pedida) ? pedida : padrao;
}
