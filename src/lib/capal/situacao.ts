// Situação de cada matrícula para a faixa, as Coletas e Ajustes (regra única).

export type Situacao =
  | "pausada"
  | "senha_recusada"
  | "sem_senha"
  | "sem_coleta"
  | "coletando"
  | "em_dia"
  | "atrasada"
  | "parcial"
  | "falha";

export interface StatusMatricula {
  matricula: string;
  ativa: boolean;
  tem_senha: boolean;
  ultima_status: string | null;
  ultima_iniciada_em: string | null;
  ultima_concluida_em: string | null;
  ultima_boa_em: string | null;
  /** a coleta pausou a conta porque a CAPAL recusou a senha */
  pausada_por_login_em?: string | null;
}

const HORA = 3600_000;
/** Uma coleta por dia: até 26 h desde a última boa ainda está em dia. */
export const LIMITE_EM_DIA_HORAS = 26;
/** Execução sem conclusão há menos disso ainda está rodando. */
export const LIMITE_COLETANDO_MIN = 15;

export function situacaoDaMatricula(s: StatusMatricula, agora: Date = new Date()): Situacao {
  if (!s.ativa) return "pausada";
  if (s.pausada_por_login_em) return "senha_recusada";
  if (!s.tem_senha) return "sem_senha";
  if (!s.ultima_status) return "sem_coleta";
  const t = agora.getTime();
  if (s.ultima_status === "em_andamento") {
    const inicio = s.ultima_iniciada_em ? Date.parse(s.ultima_iniciada_em) : NaN;
    // aberta há mais de 15 min: a execução foi interrompida
    return t - inicio < LIMITE_COLETANDO_MIN * 60_000 ? "coletando" : "falha";
  }
  if (s.ultima_status === "falha") return "falha";
  const boa = s.ultima_boa_em ? Date.parse(s.ultima_boa_em) : NaN;
  if (Number.isNaN(boa) || t - boa > LIMITE_EM_DIA_HORAS * HORA) return "atrasada";
  if (s.ultima_status === "parcial") return "parcial";
  return "em_dia";
}

export const ROTULO_SITUACAO: Record<Situacao, { rotulo: string; classe: string }> = {
  pausada: { rotulo: "Pausada", classe: "text-muted-foreground bg-muted" },
  senha_recusada: { rotulo: "Senha recusada", classe: "text-destructive bg-destructive/10" },
  sem_senha: { rotulo: "Sem senha", classe: "text-agro-amber bg-agro-amber/10" },
  sem_coleta: { rotulo: "Ainda não coletado", classe: "text-muted-foreground bg-muted" },
  coletando: { rotulo: "Coletando", classe: "text-agro-blue bg-agro-blue/10" },
  em_dia: { rotulo: "Em dia", classe: "text-agro-green bg-agro-green/10" },
  atrasada: { rotulo: "Atrasada", classe: "text-agro-amber bg-agro-amber/10" },
  parcial: { rotulo: "Parcial", classe: "text-agro-amber bg-agro-amber/10" },
  falha: { rotulo: "Falhou", classe: "text-destructive bg-destructive/10" },
};
