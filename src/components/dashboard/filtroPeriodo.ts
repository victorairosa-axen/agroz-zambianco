export interface PeriodoDashboard {
  inicio: string;
  fim: string;
}

export interface FiltroPeriodoDashboard {
  aplicado: PeriodoDashboard;
  rascunho: PeriodoDashboard;
}

export type AcaoFiltroPeriodoDashboard =
  | { tipo: "editar"; campo: keyof PeriodoDashboard; valor: string }
  /** Troca as duas datas do rascunho de uma vez (pílulas Mês/30 dias/Ano do FiltroPeriodo). */
  | { tipo: "definir"; periodo: PeriodoDashboard }
  | { tipo: "aplicar" };

export function periodoAnoCalendario(agora = new Date()): PeriodoDashboard {
  const ano = agora.getFullYear();
  return { inicio: `${ano}-01-01`, fim: `${ano}-12-31` };
}

export function filtroPeriodoInicial(agora = new Date()): FiltroPeriodoDashboard {
  const periodo = periodoAnoCalendario(agora);
  return { aplicado: periodo, rascunho: periodo };
}

export function periodoValido(periodo: PeriodoDashboard): boolean {
  return Boolean(periodo.inicio && periodo.fim && periodo.inicio <= periodo.fim);
}

export function chaveResumoDashboard(periodo: PeriodoDashboard): string {
  const query = new URLSearchParams({ inicio: periodo.inicio, fim: periodo.fim });
  return `/dashboard/resumo-real?${query.toString()}`;
}

export function reduzirFiltroPeriodoDashboard(
  estado: FiltroPeriodoDashboard,
  acao: AcaoFiltroPeriodoDashboard,
): FiltroPeriodoDashboard {
  if (acao.tipo === "definir") {
    return { ...estado, rascunho: { inicio: acao.periodo.inicio, fim: acao.periodo.fim } };
  }

  if (acao.tipo === "editar") {
    return {
      ...estado,
      rascunho: { ...estado.rascunho, [acao.campo]: acao.valor },
    };
  }

  if (!periodoValido(estado.rascunho)) return estado;

  const periodo = { ...estado.rascunho };
  return { aplicado: periodo, rascunho: periodo };
}
