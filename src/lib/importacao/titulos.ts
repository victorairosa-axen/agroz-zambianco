// Regra pura de classificação de títulos individuais (a pagar / a receber).
// Usada pelo validador do servidor e coberta por testes.

export type SituacaoTitulo = "pendente" | "parcial" | "quitado" | "cancelado";

export interface EntradaTitulo {
  valor_titulo: number;
  pago: number | null; // null = coluna vazia no arquivo
  pendente: number | null;
  status: string | null;
}

export interface ClassificacaoTitulo {
  situacao: SituacaoTitulo;
  valor_pago: number;
  valor_pendente: number;
  erros: string[];
  avisos: string[];
}

const norm = (s: string | null) =>
  (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export const ehStatusCancelado = (s: string | null) => /(cancelad|estornad|anulad)/.test(norm(s));

const r2 = (v: number) => Math.round(v * 100) / 100;

export function classificarTitulo(e: EntradaTitulo): ClassificacaoTitulo {
  const erros: string[] = [];
  const avisos: string[] = [];
  const vt = e.valor_titulo;
  let pago = e.pago;
  let pend = e.pendente;

  // Cancelado: histórico, valores preservados como vieram, sem regra pago+pendente
  if (ehStatusCancelado(e.status)) {
    if ((pago ?? 0) < 0 || (pend ?? 0) < 0) erros.push("Valores pago/pendente não podem ser negativos");
    avisos.push("Título cancelado — gravado como histórico, não entra no saldo em aberto");
    return { situacao: "cancelado", valor_pago: r2(pago ?? 0), valor_pendente: r2(pend ?? 0), erros, avisos };
  }

  const st = norm(e.status);
  if (pago == null && pend == null) {
    if (/(pago|quitad|liquidad|recebid|baixad)/.test(st)) { pago = vt; pend = 0; }
    else { pago = 0; pend = vt; avisos.push("Sem valor pago/pendente — considerado totalmente em aberto"); }
  } else if (pago == null) pago = Math.max(0, vt - (pend ?? 0));
  else if (pend == null) pend = Math.max(0, vt - pago);
  if (pago! < 0 || pend! < 0) erros.push("Valores pago/pendente não podem ser negativos");
  if (vt && Math.abs(pago! + pend! - vt) > 0.01)
    avisos.push("Pago + pendente difere do valor do título — mantidos como no arquivo");
  const situacao: SituacaoTitulo = pend! <= 0.005 ? "quitado" : pago! > 0.005 ? "parcial" : "pendente";
  return { situacao, valor_pago: r2(pago!), valor_pendente: r2(pend!), erros, avisos };
}
