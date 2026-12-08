// Filtro de data único (FiltroPeriodo): regras puras, testadas sem DOM.
// Modos no padrão das pílulas da CAPAL: Mês (com ‹ ›), 30 dias, Ano e Escolher datas.
// "Tudo" existe só para telas que já tinham a opção "Todos" (custos da frota).
import { hojeBrasil, somarDias } from "@/lib/capal/consulta";

export type ModoPeriodo = "mes" | "30d" | "ano" | "livre" | "tudo";
/** `mes` de 1 a 12. */
export type MesAno = { ano: number; mes: number };
export type Intervalo = { inicio: string; fim: string };
export type EstadoPeriodo = {
  modo: ModoPeriodo;
  mes: MesAno;
  ano: number;
  livre: Intervalo;
};
export type LimitesMes = { min?: MesAno | undefined; max?: MesAno | undefined };
export type LimitesAno = { min?: number | undefined; max?: number | undefined };

export const ROTULO_MODO: Record<ModoPeriodo, string> = {
  mes: "Mês",
  "30d": "30 dias",
  ano: "Ano",
  livre: "Escolher datas",
  tudo: "Tudo",
};

export const MODOS_PADRAO: readonly ModoPeriodo[] = ["mes", "30d", "ano", "livre"];

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const dois = (n: number) => String(n).padStart(2, "0");

export const mesDe = (iso: string): MesAno => ({
  ano: Number(iso.slice(0, 4)),
  mes: Number(iso.slice(5, 7)),
});

/** 1º e último dia do mês ("2026-02-01" a "2026-02-28"). */
export function intervaloDoMes({ ano, mes }: MesAno): Intervalo {
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return { inicio: `${ano}-${dois(mes)}-01`, fim: `${ano}-${dois(mes)}-${dois(ultimo)}` };
}

export const intervaloDoAno = (ano: number): Intervalo => ({
  inicio: `${ano}-01-01`,
  fim: `${ano}-12-31`,
});

/** Últimos 30 dias até hoje (mesma conta da tela CAPAL). */
export const intervalo30Dias = (hoje: string): Intervalo => ({
  inicio: somarDias(hoje, -30),
  fim: hoje,
});

export function estadoInicial(
  modo: ModoPeriodo = "mes",
  hoje: string = hojeBrasil(),
): EstadoPeriodo {
  const mes = mesDe(hoje);
  return { modo, mes, ano: mes.ano, livre: intervaloDoMes(mes) };
}

/** Intervalo que o filtro representa. `null` em "Tudo" (sem limite de data). */
export function intervaloDoEstado(e: EstadoPeriodo, hoje: string = hojeBrasil()): Intervalo | null {
  switch (e.modo) {
    case "mes":
      return intervaloDoMes(e.mes);
    case "30d":
      return intervalo30Dias(hoje);
    case "ano":
      return intervaloDoAno(e.ano);
    case "livre":
      return e.livre;
    case "tudo":
      return null;
  }
}

const valorMes = (m: MesAno) => m.ano * 12 + (m.mes - 1);
const doValor = (v: number): MesAno => ({ ano: Math.floor(v / 12), mes: (v % 12) + 1 });

/** Mês anterior/seguinte, virando o ano, sem passar dos limites. */
export function andarMes(m: MesAno, passo: number, limites: LimitesMes = {}): MesAno {
  let v = valorMes(m) + passo;
  if (limites.min) v = Math.max(v, valorMes(limites.min));
  if (limites.max) v = Math.min(v, valorMes(limites.max));
  return doValor(v);
}

export function podeAndarMes(m: MesAno, passo: number, limites: LimitesMes = {}): boolean {
  const alvo = andarMes(m, passo, limites);
  return valorMes(alvo) !== valorMes(m);
}

export function andarAno(ano: number, passo: number, limites: LimitesAno = {}): number {
  let a = ano + passo;
  if (limites.min !== undefined) a = Math.max(a, limites.min);
  if (limites.max !== undefined) a = Math.min(a, limites.max);
  return a;
}

/** "Dez 2026". */
export const rotuloMes = (m: MesAno) => `${MESES[m.mes - 1] ?? "?"} ${m.ano}`;

/** "01/12/2026". */
export const dataBr = (iso: string) =>
  iso && iso.length >= 10 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "";

/** Texto do período ("01/12/2026 a 31/12/2026" ou "Todo o período"). */
export function resumoPeriodo(iv: Intervalo | null): string {
  if (!iv) return "Todo o período";
  return `${dataBr(iv.inicio)} a ${dataBr(iv.fim)}`;
}

/**
 * Descobre o modo a partir de um intervalo já existente (Dashboard começa com o ano inteiro):
 * ano-calendário → Ano; mês inteiro → Mês; últimos 30 dias → 30 dias; o resto → Escolher datas.
 */
export function estadoDoIntervalo(iv: Intervalo, hoje: string = hojeBrasil()): EstadoPeriodo {
  const base = estadoInicial("livre", hoje);
  const comLivre = { ...base, livre: { ...iv } };
  if (!iv.inicio || !iv.fim) return comLivre;
  const ini = mesDe(iv.inicio);
  if (iv.inicio === intervaloDoAno(ini.ano).inicio && iv.fim === intervaloDoAno(ini.ano).fim)
    return { ...comLivre, modo: "ano", ano: ini.ano };
  const doMes = intervaloDoMes(ini);
  if (iv.inicio === doMes.inicio && iv.fim === doMes.fim)
    return { ...comLivre, modo: "mes", mes: ini, ano: ini.ano };
  const trinta = intervalo30Dias(hoje);
  if (iv.inicio === trinta.inicio && iv.fim === trinta.fim) return { ...comLivre, modo: "30d" };
  return comLivre;
}

/** Troca de modo levando junto o mês/ano já escolhido (Mês ↔ Ano não perde a referência). */
export function trocarModo(e: EstadoPeriodo, modo: ModoPeriodo): EstadoPeriodo {
  if (modo === e.modo) return e;
  if (modo === "ano" && e.modo === "mes") return { ...e, modo, ano: e.mes.ano };
  if (modo === "mes" && e.modo === "ano" && e.mes.ano !== e.ano)
    return { ...e, modo, mes: { ano: e.ano, mes: e.mes.mes } };
  return { ...e, modo };
}
