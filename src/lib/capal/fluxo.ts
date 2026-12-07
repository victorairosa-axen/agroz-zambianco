// Conta movimento da CAPAL no fluxo de caixa geral (decisão D4).
//
// Decisão do Victor (2026-12-07): a conta `capal-<matrícula>` ENTRA nos totais
// do fluxo de caixa do Financeiro. Antes (orientação de 2026-12-03) ela ficava
// fora e aparecia só na tela Financeiro › CAPAL.
//
// Atenção: um pagamento do banco à CAPAL aparece como saída no banco e como
// entrada na conta CAPAL; com as duas contas nos totais, essa transferência
// aparece dos dois lados.
//
// Para voltar a deixar fora: trocar CAPAL_NOS_TOTAIS_DO_FLUXO para false (nada
// mais muda).

export const CAPAL_NOS_TOTAIS_DO_FLUXO = true;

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
