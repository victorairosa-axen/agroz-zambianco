// Regras puras das telas CAPAL (Financeiro › CAPAL e Produção › Grãos CAPAL):
// conferência do saldo do extrato, última posição por matrícula e cruzamento
// dos romaneios da CAPAL com a Coleta. Cobertas por consulta.test.ts.

export const PREFIXO_CONTA = "capal-";
export const matriculaDaConta = (contaId: string | null | undefined) =>
  contaId?.startsWith(PREFIXO_CONTA) ? contaId.slice(PREFIXO_CONTA.length) : null;

/** Dia de hoje no horário de Brasília (o servidor roda em UTC). */
export function hojeBrasil(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}

export function somarDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const n = (v: unknown) => Number(v ?? 0) || 0;

export interface LinhaExtratoTela {
  conta_id: string;
  data: string;
  ref_externa: string | null;
  tipo: string;
  valor: number | string;
  saldo_informado: number | string | null;
}

/** Sequência do lançamento no dia (último pedaço de capal|matrícula|data|seq). */
export const sequenciaDaRef = (ref: string | null) =>
  Number(ref?.split("|")[3]?.split("#")[0] ?? 0) || 0;

export function ordenarExtrato<T extends LinhaExtratoTela>(linhas: T[]): T[] {
  return [...linhas].sort(
    (a, b) =>
      a.data.localeCompare(b.data) ||
      a.conta_id.localeCompare(b.conta_id) ||
      sequenciaDaRef(a.ref_externa) - sequenciaDaRef(b.ref_externa),
  );
}

export interface ResumoExtrato {
  matricula: string;
  lancamentos: number;
  entradas: number;
  saidas: number;
  saldo_inicial: number | null;
  saldo_final: number | null;
  /** null quando a CAPAL não informou saldo corrente para conferir. */
  saldo_confere: boolean | null;
}

/** Por matrícula: entradas, saídas, saldo inicial e final e se o saldo informado
 *  pela CAPAL fecha lançamento a lançamento no período. */
export function resumirExtrato(linhas: LinhaExtratoTela[]): ResumoExtrato[] {
  const grupos = new Map<string, LinhaExtratoTela[]>();
  for (const l of ordenarExtrato(linhas)) {
    const m = matriculaDaConta(l.conta_id) ?? l.conta_id;
    grupos.set(m, [...(grupos.get(m) ?? []), l]);
  }
  return [...grupos.entries()].map(([matricula, ls]) => {
    let entradas = 0;
    let saidas = 0;
    let confere: boolean | null = null;
    let anterior: number | null = null;
    let inicial: number | null = null;
    for (const l of ls) {
      const sinal = l.tipo === "saida" ? -n(l.valor) : n(l.valor);
      if (sinal >= 0) entradas += sinal;
      else saidas -= sinal;
      const saldo = l.saldo_informado == null ? null : n(l.saldo_informado);
      if (saldo === null) continue;
      if (anterior === null) inicial = r2(saldo - sinal);
      else confere = (confere ?? true) && Math.abs(anterior + sinal - saldo) <= 0.01;
      anterior = saldo;
    }
    if (confere === null && anterior !== null) confere = true;
    return {
      matricula,
      lancamentos: ls.length,
      entradas: r2(entradas),
      saidas: r2(saidas),
      saldo_inicial: inicial,
      saldo_final: anterior,
      saldo_confere: confere,
    };
  });
}

/** Mantém só a posição mais recente de cada matrícula (saldos, grãos, vendas futuras). */
export function ultimaPosicao<T extends { matricula: string; data_referencia: string }>(
  linhas: T[],
): T[] {
  const maior = new Map<string, string>();
  for (const l of linhas)
    if ((maior.get(l.matricula) ?? "") < l.data_referencia)
      maior.set(l.matricula, l.data_referencia);
  return linhas.filter((l) => maior.get(l.matricula) === l.data_referencia);
}

export type CruzamentoRomaneio = "encontrado" | "so_capal" | "peso_difere";

const numeroRomaneio = (s: string | null | undefined) =>
  String(s ?? "")
    .replace(/\D/g, "")
    .replace(/^0+/, "");

/** Cada romaneio da CAPAL contra a Coleta da safra, pelo número (zeros à esquerda ignorados).
 *  Peso difere quando a diferença passa de `toleranciaKg`. */
export function cruzarRomaneios<
  A extends { numero: string | null; quantidade: number | string | null },
  B extends { romaneio: string | null; peso_liquido: number | string },
>(capal: A[], coleta: B[], toleranciaKg = 1) {
  const porNumero = new Map<string, B>();
  for (const c of coleta) {
    const k = numeroRomaneio(c.romaneio);
    if (k) porNumero.set(k, c);
  }
  const usados = new Set<string>();
  const linhas = capal.map((r) => {
    const k = numeroRomaneio(r.numero);
    const achado = k ? porNumero.get(k) : undefined;
    if (!achado)
      return {
        ...r,
        cruzamento: "so_capal" as CruzamentoRomaneio,
        peso_coleta: null,
        diferenca_kg: null,
      };
    usados.add(k);
    const dif = r.quantidade == null ? null : r2(n(r.quantidade) - n(achado.peso_liquido));
    return {
      ...r,
      cruzamento: (dif !== null && Math.abs(dif) > toleranciaKg
        ? "peso_difere"
        : "encontrado") as CruzamentoRomaneio,
      peso_coleta: n(achado.peso_liquido),
      diferenca_kg: dif,
    };
  });
  const soNaColeta = [...porNumero.keys()].filter((k) => !usados.has(k)).length;
  return { linhas, so_na_coleta: soNaColeta };
}

/** Janela de datas da safra para os romaneios: as datas da Coleta com 30 dias de folga;
 *  sem Coleta, os anos da safra inteiros. */
export function janelaDaSafra(
  datasColeta: string[],
  anos: { ano_inicio: number | null; ano_fim: number | null },
): { inicio: string; fim: string } | null {
  if (datasColeta.length) {
    const ord = [...datasColeta].sort();
    return { inicio: somarDias(ord[0]!, -30), fim: somarDias(ord[ord.length - 1]!, 30) };
  }
  if (!anos.ano_inicio) return null;
  return { inicio: `${anos.ano_inicio}-01-01`, fim: `${anos.ano_fim ?? anos.ano_inicio}-12-31` };
}

/** Texto seguro para filtro `ilike` do PostgREST (sem vírgula, parênteses nem curingas). */
export const buscaSegura = (s: string | null) =>
  (s ?? "")
    .replace(/[,()%*_\\]/g, " ")
    .trim()
    .slice(0, 60);

export const listaMatriculas = (s: string | null) =>
  (s ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter((m) => /^[0-9]{1,10}$/.test(m));

export const dataOuNulo = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
