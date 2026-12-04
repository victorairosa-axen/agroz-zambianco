// Contas só de apresentação do Dashboard (onda 2 do redesign). Usam apenas o que a API já devolve:
// orçado e gasto por mês (`/dashboard/evolucao-orcamento`) e os totais de `/dashboard/indicadores`.

export const MESES_ABREV = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

export const MESES_NOME = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export type MesEvolucao = { mes: number; orcado: number; gasto: number };

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Converte o que vem da API (números podem chegar como texto) e ordena por mês. */
export function normalizarEvolucao(
  dados: readonly { mes: unknown; orcado: unknown; gasto: unknown }[] | undefined,
): MesEvolucao[] {
  return (dados ?? [])
    .map((d) => ({ mes: num(d.mes), orcado: num(d.orcado), gasto: num(d.gasto) }))
    .filter((d) => d.mes >= 1 && d.mes <= 12)
    .sort((a, b) => a.mes - b.mes);
}

export const rotuloMes = (mes: number) => MESES_ABREV[mes - 1] ?? String(mes);
export const nomeMes = (mes: number) => MESES_NOME[mes - 1] ?? `Mês ${mes}`;

/** Soma corrida: [1, 2, 3] → [1, 3, 6]. */
export function acumular(valores: readonly number[]): number[] {
  let t = 0;
  return valores.map((v) => (t += v));
}

export type ResumoMes = {
  mes: number;
  orcado: number;
  gasto: number;
  /** Orçado menos gasto no mês (positivo = sobrou). */
  diferenca: number;
  orcadoAcumulado: number;
  gastoAcumulado: number;
  /** Orçado acumulado menos gasto acumulado até o mês. */
  diferencaAcumulada: number;
};

/** Números do mês escolhido no gráfico, com o acumulado do ano até ele. */
export function resumoDoMes(evolucao: readonly MesEvolucao[], mes: number): ResumoMes | null {
  const atual = evolucao.find((m) => m.mes === mes);
  if (!atual) return null;
  const ate = evolucao.filter((m) => m.mes <= mes);
  const orcadoAcumulado = ate.reduce((t, m) => t + m.orcado, 0);
  const gastoAcumulado = ate.reduce((t, m) => t + m.gasto, 0);
  return {
    mes,
    orcado: atual.orcado,
    gasto: atual.gasto,
    diferenca: atual.orcado - atual.gasto,
    orcadoAcumulado,
    gastoAcumulado,
    diferencaAcumulada: orcadoAcumulado - gastoAcumulado,
  };
}

/**
 * Variação do gasto no último mês com gasto em relação ao mês anterior a ele.
 * Gastar menos é "bom". Sem dois meses com gasto, não há variação.
 */
export function variacaoDoGasto(
  evolucao: readonly MesEvolucao[],
): { texto: string; bom: boolean } | null {
  const comGasto = evolucao.filter((m) => m.gasto > 0);
  const ultimo = comGasto[comGasto.length - 1];
  const anterior = comGasto[comGasto.length - 2];
  if (!ultimo || !anterior) return null;
  const pct = ((ultimo.gasto - anterior.gasto) / anterior.gasto) * 100;
  if (!Number.isFinite(pct)) return null;
  const sinal = pct >= 0 ? "+" : "−";
  const valor = Math.abs(pct).toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return {
    texto: `${sinal}${valor}% em ${rotuloMes(ultimo.mes)} vs. ${rotuloMes(anterior.mes)}`,
    bom: pct <= 0,
  };
}

/** Gasto sobre orçado, em %. Sem orçamento, não há nível. */
export function nivelDeAlerta(gasto: number, orcado: number): number | null {
  if (!Number.isFinite(gasto) || !Number.isFinite(orcado) || orcado <= 0) return null;
  return (gasto / orcado) * 100;
}

/** Cor do trilho do nível de alerta: verde até 80%, âmbar (atenção) até 100%, vermelho acima. */
export function tomDoAlerta(pct: number | null): "accent" | "warn" | "error" {
  if (pct === null || pct < 80) return "accent";
  return pct <= 100 ? "warn" : "error";
}

/** Fatia de cada categoria no total, em %, com uma casa. */
export function participacoes(valores: readonly number[]): number[] {
  const total = valores.reduce((t, v) => t + Math.max(0, v), 0);
  return valores.map((v) => (total > 0 ? (Math.max(0, v) / total) * 100 : 0));
}
