// Filtro "Conta bancária" da aba Extrato (R39 da revisão do ZamRev): antes, o
// seletor existia mas a lista não olhava a conta. Com o D4 (CAPAL nos totais),
// é o jeito de separar banco e CAPAL.

export const TODAS_AS_CONTAS = "TODAS";
export const SEM_CONTA = "SEM";

/** A linha do extrato passa no filtro de conta escolhido? */
export function passaFiltroConta(contaId: string | null | undefined, filtro: string): boolean {
  if (filtro === TODAS_AS_CONTAS) return true;
  if (filtro === SEM_CONTA) return !contaId;
  return contaId === filtro;
}

/**
 * Opções do seletor: todas, cada conta e, só se houver linha sem conta (lançamento
 * manual), "Sem conta" — senão essas linhas ficariam fora de qualquer filtro.
 */
export function opcoesFiltroConta(
  contas: readonly { id: string; nome: string }[],
  extrato: readonly { conta_id?: string | null }[],
): { v: string; label: string }[] {
  const opcoes = [
    { v: TODAS_AS_CONTAS, label: "Todas as contas" },
    ...contas.map((c) => ({ v: c.id, label: c.nome })),
  ];
  if (extrato.some((r) => !r.conta_id)) opcoes.push({ v: SEM_CONTA, label: "Sem conta" });
  return opcoes;
}
