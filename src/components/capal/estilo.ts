// Tons e classes das telas CAPAL na base visual (onda 6 do redesign).
// Só aparência: os rótulos continuam vindo de @/lib/capal/situacao e das telas.

import type { Situacao } from "@/lib/capal/situacao";
import type { Tom } from "@/visual";

/** Cor do selo de cada situação da matrícula. Verde só para "em dia"; âmbar só para atenção. */
export const TOM_SITUACAO: Record<Situacao, Tom> = {
  pausada: "neutro",
  senha_recusada: "error",
  sem_senha: "warn",
  sem_coleta: "neutro",
  coletando: "info",
  em_dia: "ok",
  atrasada: "warn",
  parcial: "warn",
  falha: "error",
};

/** Situação de um título a pagar. */
export const TOM_TITULO: Record<string, Tom> = {
  pendente: "warn",
  parcial: "info",
  quitado: "ok",
  cancelado: "neutro",
};

/** Situação de uma execução do coletor. */
export const TOM_COLETA: Record<string, Tom> = {
  concluida: "ok",
  parcial: "warn",
  falha: "error",
  em_andamento: "info",
};

/** Linhas de tabela que entram animadas: só as primeiras (tabelas de até 5.000 títulos). */
export const LINHAS_ANIMADAS = 30;

export const MESES = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];
