// Regras puras da sincronização CAPAL (sem banco): validação do lote enviado
// pelo coletor (scripts/capal/capal/lote.py) e conversão para as linhas de
// extrato, títulos e posições. Cobertas por lote.test.ts.

import { classificarTitulo, type SituacaoTitulo } from "@/lib/importacao/titulos";

export const VERSAO_LOTE = 1;
export const TIPOS_CAPAL = [
  "extrato",
  "titulos_pagar",
  "saldos",
  "saldo_graos",
  "vendas_futuras",
  "romaneios",
  "compras",
] as const;
export type TipoCapal = (typeof TIPOS_CAPAL)[number];
export const TIPOS_POSICAO = [
  "saldos",
  "saldo_graos",
  "vendas_futuras",
  "romaneios",
  "compras",
] as const;
export type TipoPosicao = (typeof TIPOS_POSICAO)[number];
export type StatusColeta = "concluida" | "parcial" | "falha";

export interface DocumentoLote {
  tipo: string;
  inicio: string;
  fim: string;
  hash: string;
  content_type: string;
  origem?: string | null;
  tamanho?: number;
  conteudo_json?: unknown;
  conteudo_base64?: string | null;
}

export interface LancamentoLote {
  data: string;
  sequencia: number;
  tipo: "entrada" | "saida";
  historico: string;
  documento?: string | null;
  valor: string;
  saldo?: string | null;
}

export interface TituloLote {
  documento: string;
  codigo_tipo?: string | null;
  descricao?: string | null;
  emissao?: string | null;
  vencimento: string;
  valor: string;
  valor_pago: string;
  pendente: string;
}

export interface LoteCapal {
  versao: number;
  matricula: string;
  periodo: { inicio: string; fim: string };
  coleta: {
    iniciada_em: string;
    concluida_em: string;
    status: StatusColeta;
    tipos: string[];
    erro?: string | null;
    erros_por_tipo?: Record<string, string>;
  };
  documentos: DocumentoLote[];
  extrato: {
    inicio: string;
    fim: string;
    saldo_inicial: string | null;
    saldo_final: string | null;
    saldo_confere: boolean | null;
    lancamentos: LancamentoLote[];
  } | null;
  titulos_pagar: {
    inicio: string;
    fim: string;
    total_informado: string | null;
    total_confere: boolean | null;
    titulos: TituloLote[];
  } | null;
}

const MATRICULA = /^[0-9]{1,10}$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const HASH = /^[0-9a-f]{16,128}$/i;
const DECIMAL = /^-?\d+(\.\d+)?$/;
// 25 fatias de contas a pagar + até 60 páginas de compras + os demais tipos
const LIMITE_DOCUMENTOS = 120;
const LIMITE_LINHAS = 20000;

export const contaIdDaMatricula = (matricula: string) => `capal-${matricula}`;
export const refExtrato = (matricula: string, data: string, sequencia: number) =>
  `capal|${matricula}|${data}|${sequencia}`;
export const chaveTitulo = (matricula: string, documento: string, vencimento: string) =>
  `capal|${matricula}|${documento.trim()}|${vencimento}`;

const dataValida = (s: unknown): s is string =>
  typeof s === "string" && DATA.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
const decimal = (s: unknown): number | null => {
  if (s === null || s === undefined || s === "") return null;
  const t = String(s).trim();
  return DECIMAL.test(t) ? Number(t) : null;
};
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Confere a forma do lote. Devolve a lista de problemas (vazia = válido). */
export function problemasDoLote(l: unknown): string[] {
  const p: string[] = [];
  if (!l || typeof l !== "object") return ["Lote ausente ou não é um objeto"];
  const lote = l as Partial<LoteCapal>;
  if (lote.versao !== VERSAO_LOTE)
    p.push(`Versão do lote ${String(lote.versao)} não suportada (esperada ${VERSAO_LOTE})`);
  if (typeof lote.matricula !== "string" || !MATRICULA.test(lote.matricula))
    p.push("Matrícula inválida");
  if (!lote.periodo || !dataValida(lote.periodo.inicio) || !dataValida(lote.periodo.fim))
    p.push("Período inválido");
  else if (lote.periodo.inicio > lote.periodo.fim) p.push("Período com início depois do fim");
  const c = lote.coleta;
  if (!c || Number.isNaN(Date.parse(c.iniciada_em)) || Number.isNaN(Date.parse(c.concluida_em)))
    p.push("Datas da coleta inválidas");
  else if (!["concluida", "parcial", "falha"].includes(c.status))
    p.push(`Status de coleta inválido: ${c.status}`);
  if (!Array.isArray(lote.documentos)) p.push("Lista de documentos ausente");
  else {
    if (lote.documentos.length > LIMITE_DOCUMENTOS)
      p.push(`Mais de ${LIMITE_DOCUMENTOS} documentos num lote`);
    lote.documentos.forEach((d, i) => {
      if (!d || !TIPOS_CAPAL.includes(d.tipo as TipoCapal))
        p.push(`Documento ${i + 1}: tipo desconhecido`);
      else if (!HASH.test(String(d.hash)) || !dataValida(d.inicio) || !dataValida(d.fim))
        p.push(`Documento ${i + 1} (${d.tipo}): hash ou período inválido`);
      else if (d.conteudo_json == null && !d.conteudo_base64)
        p.push(`Documento ${i + 1} (${d.tipo}): sem conteúdo`);
    });
  }
  const e = lote.extrato;
  if (e) {
    if (!Array.isArray(e.lancamentos)) p.push("Extrato sem lista de lançamentos");
    else if (e.lancamentos.length > LIMITE_LINHAS)
      p.push(`Extrato com mais de ${LIMITE_LINHAS} lançamentos`);
    else
      e.lancamentos.forEach((x, i) => {
        if (!dataValida(x.data) || !Number.isInteger(x.sequencia) || decimal(x.valor) === null)
          p.push(`Lançamento ${i + 1}: data, sequência ou valor inválido`);
        else if (x.tipo !== "entrada" && x.tipo !== "saida")
          p.push(`Lançamento ${i + 1}: tipo inválido`);
      });
  }
  const t = lote.titulos_pagar;
  if (t) {
    if (!Array.isArray(t.titulos)) p.push("Contas a pagar sem lista de títulos");
    else if (!dataValida(t.inicio) || !dataValida(t.fim)) p.push("Janela de vencimentos inválida");
    else if (t.titulos.length > LIMITE_LINHAS) p.push(`Mais de ${LIMITE_LINHAS} títulos`);
    else
      t.titulos.forEach((x, i) => {
        if (!String(x.documento ?? "").trim() || !dataValida(x.vencimento))
          p.push(`Título ${i + 1}: documento ou vencimento inválido`);
        else if ([x.valor, x.valor_pago, x.pendente].some((v) => decimal(v) === null))
          p.push(`Título ${i + 1}: valor inválido`);
      });
  }
  return p.slice(0, 20);
}

// ---------- extrato ----------

export interface LinhaExtratoCapal {
  conta_id: string;
  data: string;
  historico: string;
  fornecedor: string;
  valor: number;
  tipo: "entrada" | "saida";
  categoria: string | null;
  observacao: string | null;
  origem: "importacao";
  ref_externa: string;
  saldo_informado: number | null;
}

/** Lançamentos do lote como linhas de extrato_lancamentos (valor sempre positivo; o tipo dá o sentido). */
export function linhasExtrato(lote: LoteCapal, contaId: string): LinhaExtratoCapal[] {
  const vistos = new Set<string>();
  const linhas: LinhaExtratoCapal[] = [];
  for (const x of lote.extrato?.lancamentos ?? []) {
    const ref = refExtrato(lote.matricula, x.data, x.sequencia);
    if (vistos.has(ref)) continue;
    vistos.add(ref);
    const doc = String(x.documento ?? "").trim();
    linhas.push({
      conta_id: contaId,
      data: x.data,
      historico: String(x.historico ?? "").trim() || "Movimento CAPAL",
      fornecedor: "CAPAL",
      valor: r2(Math.abs(decimal(x.valor) ?? 0)),
      tipo: x.tipo,
      categoria: null,
      observacao: doc ? `Doc. ${doc}` : null,
      origem: "importacao",
      ref_externa: ref,
      saldo_informado: decimal(x.saldo),
    });
  }
  return linhas;
}

// ---------- títulos ----------

export interface LinhaTituloCapal {
  tipo: "pagar";
  chave: string;
  documento: string;
  contraparte: string;
  descricao: string | null;
  data_emissao: string | null;
  data_vencimento: string;
  valor_titulo: number;
  valor_pago: number;
  valor_pendente: number;
  situacao: SituacaoTitulo;
  status_original: string;
  matricula_origem: string;
}

export function linhasTitulos(lote: LoteCapal): LinhaTituloCapal[] {
  const usados = new Map<string, number>();
  return (lote.titulos_pagar?.titulos ?? []).map((t) => {
    const base = chaveTitulo(lote.matricula, t.documento, t.vencimento);
    // mesmo documento e vencimento duas vezes na resposta: parcelas distintas
    const n = (usados.get(base) ?? 0) + 1;
    usados.set(base, n);
    const valor = decimal(t.valor) ?? 0;
    const cls = classificarTitulo({
      valor_titulo: valor,
      pago: decimal(t.valor_pago),
      pendente: decimal(t.pendente),
      status: null,
    });
    const desc = [t.codigo_tipo, t.descricao]
      .map((s) => String(s ?? "").trim())
      .filter(Boolean)
      .join(" · ");
    return {
      tipo: "pagar",
      chave: n === 1 ? base : `${base}#${n}`,
      documento: String(t.documento).trim(),
      contraparte: "CAPAL",
      descricao: desc || null,
      data_emissao: dataValida(t.emissao) ? t.emissao : null,
      data_vencimento: t.vencimento,
      valor_titulo: r2(valor),
      valor_pago: cls.valor_pago,
      valor_pendente: cls.valor_pendente,
      situacao: cls.situacao,
      status_original: "CAPAL",
      matricula_origem: lote.matricula,
    };
  });
}

export interface TituloGravado {
  chave: string;
  valor_pago: number | string | null;
  valor_pendente: number | string | null;
  situacao: string;
  data_vencimento: string;
}

/** Separa o que é novo, o que mudou (baixa, pagamento parcial) e o que está igual. */
export function compararTitulos(novos: LinhaTituloCapal[], gravados: TituloGravado[]) {
  const porChave = new Map(gravados.map((g) => [g.chave, g]));
  const inserir: LinhaTituloCapal[] = [];
  const atualizar: LinhaTituloCapal[] = [];
  let iguais = 0;
  for (const t of novos) {
    const g = porChave.get(t.chave);
    if (!g) inserir.push(t);
    else if (
      g.situacao !== t.situacao ||
      Math.abs(Number(g.valor_pago ?? 0) - t.valor_pago) > 0.005 ||
      Math.abs(Number(g.valor_pendente ?? 0) - t.valor_pendente) > 0.005
    )
      atualizar.push(t);
    else iguais++;
  }
  return { inserir, atualizar, iguais };
}

/** Títulos abertos da matrícula, com vencimento na janela consultada, que não vieram
 *  mais na resposta: a CAPAL só lista o que está em aberto, então foram baixados. */
export function titulosBaixadosPorAusencia(
  abertos: TituloGravado[],
  recebidos: LinhaTituloCapal[],
  janela: { inicio: string; fim: string },
): string[] {
  const vieram = new Set(recebidos.map((t) => t.chave));
  return abertos
    .filter((g) => (g.situacao === "pendente" || g.situacao === "parcial") && !vieram.has(g.chave))
    .filter((g) => g.data_vencimento >= janela.inicio && g.data_vencimento <= janela.fim)
    .map((g) => g.chave);
}

// ---------- posições (saldos, grãos, vendas futuras, romaneios, compras) ----------

export interface LinhaPosicaoCapal {
  matricula: string;
  tipo: TipoPosicao;
  data_referencia: string;
  chave: string;
  ordem: number;
  numero: string | null;
  produto: string | null;
  safra: string | null;
  quantidade: number | null;
  unidade: string | null;
  valor: number | null;
  dados: Record<string, unknown>;
}

type Objeto = Record<string, unknown>;
const ehObjeto = (v: unknown): v is Objeto => !!v && typeof v === "object" && !Array.isArray(v);
const semAcento = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** Primeira lista de objetos dentro da resposta (a CAPAL embrulha em níveis variados). */
export function itensDaResposta(conteudo: unknown, profundidade = 0): Objeto[] {
  if (Array.isArray(conteudo)) {
    if (conteudo.length && conteudo.every(ehObjeto)) return conteudo as Objeto[];
    for (const v of conteudo) {
      const r = itensDaResposta(v, profundidade + 1);
      if (r.length) return r;
    }
    return [];
  }
  if (!ehObjeto(conteudo) || profundidade > 4) return [];
  for (const v of Object.values(conteudo)) {
    const r = itensDaResposta(v, profundidade + 1);
    if (r.length) return r;
  }
  // um objeto só, sem lista: a própria posição (ex.: saldos e limites)
  return profundidade === 0 && Object.keys(conteudo).length ? [conteudo] : [];
}

/** Valor do primeiro campo cujo nome normalizado combina com o padrão. */
function campo(item: Objeto, padrao: RegExp): unknown {
  for (const [k, v] of Object.entries(item)) {
    if (v === null || v === undefined || v === "" || typeof v === "object") continue;
    if (padrao.test(semAcento(k))) return v;
  }
  return undefined;
}
const texto = (v: unknown) => (v === undefined ? null : String(v).trim() || null);
function numero(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const t = v.trim();
  const n = /,\d{1,4}$/.test(t) ? Number(t.replace(/\./g, "").replace(",", ".")) : Number(t);
  return Number.isFinite(n) && t !== "" ? n : null;
}
function data(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const iso = v.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1]!;
  const br = v.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : null;
}

/** Hash curto e estável de um item (FNV-1a sobre o JSON com chaves ordenadas). */
export function hashItem(item: unknown): string {
  const ordenar = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(ordenar)
      : ehObjeto(v)
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((k) => [k, ordenar(v[k])]),
          )
        : v;
  const s = JSON.stringify(ordenar(item));
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return `h${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

// Nomes de campo prováveis. O formato exato de cada resposta se confirma no
// teste de fumaça; o item inteiro fica em `dados` para reprocessar depois.
const P_NUMERO =
  /^(numero|nr|num|cod)?(romaneio|contrato|pedido|nota|nf|documento|venda)|^(numero|nr|num)$/;
const P_PRODUTO =
  /^(produto|nomeproduto|descproduto|descricaoproduto|cultura|mercadoria|item)$|produto/;
const P_SAFRA = /safra/;
const P_QUANTIDADE =
  /^(quantidade|qtd|qtde|pesoliquido|liquido|saldo(kg|sc|sacas|quantidade)?|quantidadekg|sacas|kg)$/;
const P_UNIDADE = /^(unidade|un|und|unidademedida)$/;
const P_VALOR =
  /^(valor|valortotal|total|vlr|vlrtotal|valorliquido|limite|saldo(valor|financeiro))$/;
const P_DATA = /^(data|dt)(romaneio|emissao|entrada|movimento|compra|venda|entrega)?$/;

export function linhasPosicoes(
  matricula: string,
  tipo: TipoPosicao,
  conteudo: unknown,
  diaDaColeta: string,
): LinhaPosicaoCapal[] {
  const usados = new Map<string, number>();
  const comData = tipo === "romaneios" || tipo === "compras";
  return itensDaResposta(conteudo).map((item, ordem) => {
    const num = texto(campo(item, P_NUMERO));
    const ref = (comData && data(campo(item, P_DATA))) || diaDaColeta;
    const base = num ?? hashItem(item);
    const chaveUnica = `${ref}|${base}`;
    const n = (usados.get(chaveUnica) ?? 0) + 1;
    usados.set(chaveUnica, n);
    return {
      matricula,
      tipo,
      data_referencia: ref,
      chave: n === 1 ? base : `${base}#${n}`,
      ordem,
      numero: num,
      produto: texto(campo(item, P_PRODUTO)),
      safra: texto(campo(item, P_SAFRA)),
      quantidade: numero(campo(item, P_QUANTIDADE)),
      unidade: texto(campo(item, P_UNIDADE)),
      valor: numero(campo(item, P_VALOR)),
      dados: item,
    };
  });
}

/** Situação final: falha de gravação rebaixa a coleta para parcial. */
export function statusFinal(status: StatusColeta, errosDeGravacao: number): StatusColeta {
  if (status === "concluida" && errosDeGravacao > 0) return "parcial";
  return status;
}
