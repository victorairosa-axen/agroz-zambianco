// Conta movimento da CAPAL no fluxo de caixa geral (decisão D4).
//
// O Victor ainda não decidiu se a conta `capal-<matrícula>` entra nos totais do
// Financeiro. Até lá (orientação de 2026-12-03) ela fica FORA do fluxo geral e
// aparece só na tela Financeiro › CAPAL. Motivo: um pagamento do banco à CAPAL
// aparece como saída no banco e como entrada na conta CAPAL; somar as duas
// contas conta o mesmo dinheiro duas vezes.
//
// Para incluir: trocar CAPAL_NOS_TOTAIS_DO_FLUXO para true (nada mais muda).

export const CAPAL_NOS_TOTAIS_DO_FLUXO = false;

export const PREFIXO_CONTA_CAPAL = "capal-";

/** A conta entra no fluxo geral? Lançamento sem conta continua entrando. */
export function contaEntraNoFluxo(
  contaId: string | null | undefined,
  incluirCapal: boolean = CAPAL_NOS_TOTAIS_DO_FLUXO,
): boolean {
  return incluirCapal || !String(contaId ?? "").startsWith(PREFIXO_CONTA_CAPAL);
}

/**
 * Filtro do PostgREST (`.or(...)`) com as linhas do extrato que entram no fluxo
 * geral, ou null quando não há o que filtrar. `conta_id is null` fica dentro: um
 * `not like` sozinho tiraria também os lançamentos sem conta.
 */
export function filtroDoFluxoGeral(
  incluirCapal: boolean = CAPAL_NOS_TOTAIS_DO_FLUXO,
): string | null {
  return incluirCapal ? null : `conta_id.is.null,conta_id.not.like.${PREFIXO_CONTA_CAPAL}*`;
}
