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
    /** o login respondeu "usuário ou senha recusados" (coletor >= 2026-12-03) */
    senha_recusada?: boolean;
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
    /** respostas (fatias) consultadas e quantas vieram sem a linha TOTAL (coletor >= 2026-12-03) */
    fatias?: number;
    fatias_sem_total?: number;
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

/** Lançamento já gravado com a mesma referência, como está no banco. */
export interface ExtratoGravado {
  ref_externa: string;
  data: string;
  tipo: string;
  valor: number | string;
}

/** Referências que já existem mas chegaram com outra data, tipo ou valor: sinal de que
 *  a CAPAL renumerou a sequência. Não se sobrescreve; vira erro da coleta para conferir. */
export function divergenciasExtrato(
  linhas: LinhaExtratoCapal[],
  gravados: ExtratoGravado[],
): string[] {
  const porRef = new Map(gravados.map((g) => [g.ref_externa, g]));
  return linhas
    .filter((l) => {
      const g = porRef.get(l.ref_externa);
      return (
        !!g &&
        (g.data !== l.data || g.tipo !== l.tipo || Math.abs(Number(g.valor) - l.valor) > 0.005)
      );
    })
    .map((l) => l.ref_externa);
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

/**
 * Motivo para NÃO fazer a baixa por ausência nesta coleta, ou null quando pode.
 * Uma resposta 200 vazia ou fora do formato não pode quitar títulos:
 * - a consulta precisa ter vindo sem erro, com a linha TOTAL em todas as fatias e
 *   com a soma fechando com o TOTAL;
 * - se a posição de saldos diz outro "a pagar", não baixa;
 * - se somem todos os títulos em aberto de uma vez e não há posição de saldos para
 *   confirmar, não baixa.
 */
export function bloqueioDaBaixaPorAusencia(
  lote: LoteCapal,
  abertosNaJanela: number,
  sumiram: number,
): string | null {
  const b = lote.titulos_pagar;
  if (!b) return "sem consulta de contas a pagar";
  if (lote.coleta.erros_por_tipo?.["titulos_pagar"])
    return "a consulta de contas a pagar teve erro";
  if (b.total_informado === null) return "a resposta veio sem a linha TOTAL";
  if ((b.fatias_sem_total ?? 0) > 0) return `${b.fatias_sem_total} fatia(s) sem a linha TOTAL`;
  if (b.total_confere !== true) return "a soma dos títulos não fecha com o TOTAL da CAPAL";
  const saldos = titulosConferemComSaldos(lote);
  if (saldos === false) return "os títulos lidos não batem com o a pagar da posição de saldos";
  if (saldos === null && sumiram > 0 && sumiram >= abertosNaJanela)
    return "todos os títulos em aberto sumiram de uma vez, sem posição de saldos para confirmar";
  return null;
}

/** Título que já está no Financeiro por planilha (chave sem o prefixo capal|). */
export interface TituloDePlanilha {
  id: string;
  documento: string | null;
  data_vencimento: string;
  valor_titulo: number | string;
  matricula_origem: string | null;
  situacao?: string | null;
  status_original?: string | null;
}

/** Documento comparável: só letras e dígitos, sem zeros à esquerda, em maiúsculas. */
export const documentoComparavel = (s: unknown) =>
  String(s ?? "")
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/^0+(?=.)/, "");

/**
 * Títulos em dobro com a planilha (achado 8 do ZamRev): é o mesmo título quando
 * coincidem matrícula de origem, documento (comparável), vencimento e valor
 * (centavo). Devolve os pares (chave CAPAL → id da planilha), um para um.
 * Sem documento dos dois lados não há par (R20): vencimento e valor iguais não
 * bastam para cancelar um título da planilha.
 */
export function coincidenciasComPlanilha(
  capal: LinhaTituloCapal[],
  planilha: TituloDePlanilha[],
): { chave: string; planilha_id: string }[] {
  const chaveDe = (m: unknown, doc: unknown, venc: string, valor: number | string) =>
    [String(m ?? ""), documentoComparavel(doc), venc, Number(valor).toFixed(2)].join("|");
  const livres = new Map<string, string[]>();
  for (const p of planilha) {
    if (!documentoComparavel(p.documento)) continue;
    const k = chaveDe(p.matricula_origem, p.documento, p.data_vencimento, p.valor_titulo);
    livres.set(k, [...(livres.get(k) ?? []), p.id]);
  }
  const pares: { chave: string; planilha_id: string }[] = [];
  for (const t of capal) {
    if (!documentoComparavel(t.documento)) continue;
    const ids = livres.get(
      chaveDe(t.matricula_origem, t.documento, t.data_vencimento, t.valor_titulo),
    );
    const id = ids?.shift();
    if (id) pares.push({ chave: t.chave, planilha_id: id });
  }
  return pares;
}

export const MARCA_SUBSTITUIDO = "Substituído pela CAPAL";

/**
 * Decisão D2 do Victor (2026-12-03): nas matrículas coletadas, a CAPAL substitui a
 * planilha. O título de planilha pareado não é apagado: vira `cancelado`, com a
 * marca, a chave CAPAL e a situação anterior em `status_original` (para conferir e
 * desfazer). Valores ficam como estavam. Telas e totais já ignoram `cancelado`.
 */
export function substituicaoDaPlanilha(
  planilha: Pick<TituloDePlanilha, "situacao" | "status_original">,
  chaveCapal: string,
  data: string,
): { situacao: "cancelado"; status_original: string } {
  const antes = [planilha.situacao, planilha.status_original]
    .map((x) => String(x ?? "").trim())
    .filter(Boolean)
    .join(" · ");
  return {
    situacao: "cancelado",
    status_original: `${MARCA_SUBSTITUIDO} em ${data} por ${chaveCapal}${antes ? ` · antes: ${antes}` : ""}`,
  };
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

/** Contagem compartilhada entre os documentos de um mesmo tipo (ex.: páginas de
 *  compras): evita duas linhas com a mesma chave no mesmo upsert. */
export interface ContadorPosicoes {
  usados: Map<string, number>;
  ordem: number;
  /** itens descartados por tipo (ex.: romaneio sem data reconhecida) */
  descartados: number;
}
export const novoContadorPosicoes = (): ContadorPosicoes => ({
  usados: new Map(),
  ordem: 0,
  descartados: 0,
});

type CamposPosicao = Omit<LinhaPosicaoCapal, "matricula" | "tipo" | "chave" | "ordem">;

function montarLinha(
  matricula: string,
  tipo: TipoPosicao,
  contador: ContadorPosicoes,
  base: string,
  campos: CamposPosicao,
): LinhaPosicaoCapal {
  const chaveUnica = `${campos.data_referencia}|${base}`;
  const n = (contador.usados.get(chaveUnica) ?? 0) + 1;
  contador.usados.set(chaveUnica, n);
  return {
    matricula,
    tipo,
    chave: n === 1 ? base : `${base}#${n}`,
    ordem: contador.ordem++,
    ...campos,
  };
}

const listaDeObjetos = (v: unknown): Objeto[] => (Array.isArray(v) ? v.filter(ehObjeto) : []);

/** Leitura genérica: nomes de campo prováveis (romaneios, saldo de grãos e formatos novos). */
function posicoesGenericas(
  matricula: string,
  tipo: TipoPosicao,
  itens: Objeto[],
  diaDaColeta: string,
  contador: ContadorPosicoes,
  prefixo = "",
  extras: Objeto = {},
): LinhaPosicaoCapal[] {
  const comData = tipo === "romaneios" || tipo === "compras";
  const linhas: LinhaPosicaoCapal[] = [];
  for (const item of itens) {
    const num = texto(campo(item, P_NUMERO));
    const dataDoItem = comData ? data(campo(item, P_DATA)) : null;
    // romaneio sem data reconhecida não é gravado: com a data da coleta na chave,
    // a mesma entrega seria gravada de novo todo dia (achado 10 do ZamRev)
    if (tipo === "romaneios" && !dataDoItem) {
      contador.descartados++;
      continue;
    }
    linhas.push(
      montarLinha(matricula, tipo, contador, prefixo + (num ?? hashItem(item)), {
        data_referencia: dataDoItem || diaDaColeta,
        numero: num,
        produto: texto(campo(item, P_PRODUTO)),
        safra: texto(campo(item, P_SAFRA)),
        quantidade: numero(campo(item, P_QUANTIDADE)),
        unidade: texto(campo(item, P_UNIDADE)),
        valor: numero(campo(item, P_VALOR)),
        dados: { ...item, ...extras },
      }),
    );
  }
  return linhas;
}

// Saldos e limites (PW0007/saldos_nova, formato visto em 02/12/2026): um objeto
// com os saldos na raiz, a data da posição em "data" e algumas listas.
export const ROTULOS_SALDOS: Record<string, string> = {
  contaMovimento: "Conta movimento",
  contaProducao: "Conta produção",
  contaCapital: "Conta capital",
  contaSafra: "Conta safra",
  contaOfertaEstruturada: "Oferta estruturada",
  limCredMov: "Limite de crédito (movimento)",
  limCredPrazo: "Limite de crédito (prazo)",
  limCredTotal: "Limite de crédito (total)",
  valorVencidoTotal: "Contas a pagar vencidas",
  valorAVencerTotal: "Contas a pagar a vencer",
};
/** Lista de apoio (tipos de conta), não é posição. */
const LISTAS_IGNORADAS = new Set(["listaTipoConta"]);

const ehSaldosDaRaiz = (c: unknown): c is Objeto =>
  ehObjeto(c) && Object.keys(ROTULOS_SALDOS).some((k) => k in c);

function posicoesDeSaldos(
  matricula: string,
  raiz: Objeto,
  diaDaColeta: string,
  contador: ContadorPosicoes,
): LinhaPosicaoCapal[] {
  const ref = data(raiz["data"]) ?? diaDaColeta;
  const conhecidos = Object.keys(ROTULOS_SALDOS).filter((k) => k in raiz);
  // campo numérico novo na raiz também entra, com o próprio nome
  const novos = Object.keys(raiz).filter(
    (k) => !(k in ROTULOS_SALDOS) && typeof raiz[k] === "number",
  );
  const linhas = [...conhecidos, ...novos].map((k) =>
    montarLinha(matricula, "saldos", contador, k, {
      data_referencia: ref,
      numero: null,
      produto: ROTULOS_SALDOS[k] ?? k,
      safra: null,
      quantidade: null,
      unidade: null,
      valor: numero(raiz[k]),
      dados: { campo: k },
    }),
  );
  // listas com itens (contas a pagar, conta produção, opções de venda): linha genérica
  const listas: [string, Objeto[]][] = [];
  for (const [k, v] of Object.entries(raiz)) {
    if (Array.isArray(v) && !LISTAS_IGNORADAS.has(k)) listas.push([k, listaDeObjetos(v)]);
    else if (ehObjeto(v))
      for (const [k2, v2] of Object.entries(v))
        if (Array.isArray(v2)) listas.push([`${k}.${k2}`, listaDeObjetos(v2)]);
  }
  for (const [nome, itens] of listas)
    linhas.push(
      ...posicoesGenericas(matricula, "saldos", itens, ref, contador, `${nome}:`, {
        _lista: nome,
      }),
    );
  return linhas;
}

// Vendas futuras (PW0008/saldos): saldos por produto em duas listas.
export const LISTAS_VENDAS = {
  listaSaldosVendaFutura: "venda_futura",
  listaSaldosProducao: "producao",
} as const;
const ehVendasFuturas = (c: unknown): c is Objeto =>
  ehObjeto(c) && Object.keys(LISTAS_VENDAS).some((k) => Array.isArray(c[k]));

function posicoesDeVendas(
  matricula: string,
  raiz: Objeto,
  diaDaColeta: string,
  contador: ContadorPosicoes,
): LinhaPosicaoCapal[] {
  const ref = data(raiz["data"]) ?? diaDaColeta;
  return Object.entries(LISTAS_VENDAS).flatMap(([lista, nome]) =>
    listaDeObjetos(raiz[lista]).map((item) => {
      const cod = texto(item["codItem"]);
      return montarLinha(
        matricula,
        "vendas_futuras",
        contador,
        `${nome}:${cod ?? hashItem(item)}`,
        {
          data_referencia: ref,
          numero: cod,
          produto: texto(item["descricao"] ?? item["descrItem"]),
          safra: null,
          // saldo total; sem ele, o primeiro "qt..." que vier preenchido
          quantidade: numero(item["qtSaldoTot"]) ?? numero(campo(item, /^qt/)),
          unidade: null,
          valor: null,
          dados: { ...item, _lista: nome },
        },
      );
    }),
  );
}

// Compras (PW0010/consulta-paginado): itens de nota em "resultados", 30 por página.
const ehCompras = (c: unknown): c is Objeto =>
  ehObjeto(c) && Array.isArray(c["resultados"]) && "paginasTotais" in c;

function posicoesDeCompras(
  matricula: string,
  raiz: Objeto,
  diaDaColeta: string,
  contador: ContadorPosicoes,
): LinhaPosicaoCapal[] {
  return listaDeObjetos(raiz["resultados"]).map((item) => {
    const nf = texto(item["numNf"] ?? item["nota"]);
    const partes = [nf, texto(item["codSerieNf"]), texto(item["codItem"])];
    const base = partes.every((p) => p === null)
      ? hashItem(item)
      : partes.map((p) => p ?? "").join("|");
    return montarLinha(matricula, "compras", contador, base, {
      data_referencia: data(item["data"]) ?? diaDaColeta,
      numero: nf,
      produto: texto(item["descrItem"]),
      safra: null,
      quantidade: numero(item["quantidade"]),
      unidade: texto(item["codUm"]),
      valor: numero(item["valor"]),
      dados: item,
    });
  });
}

/** Linhas de posição de um documento. Formatos confirmados no esqueleto de 02/12/2026
 *  (saldos, vendas futuras, compras) têm leitura própria; os demais usam a genérica. */
export function linhasPosicoes(
  matricula: string,
  tipo: TipoPosicao,
  conteudo: unknown,
  diaDaColeta: string,
  contador: ContadorPosicoes = novoContadorPosicoes(),
): LinhaPosicaoCapal[] {
  if (tipo === "saldos" && ehSaldosDaRaiz(conteudo))
    return posicoesDeSaldos(matricula, conteudo, diaDaColeta, contador);
  if (tipo === "vendas_futuras" && ehVendasFuturas(conteudo))
    return posicoesDeVendas(matricula, conteudo, diaDaColeta, contador);
  if (tipo === "compras" && ehCompras(conteudo))
    return posicoesDeCompras(matricula, conteudo, diaDaColeta, contador);
  return posicoesGenericas(matricula, tipo, itensDaResposta(conteudo), diaDaColeta, contador);
}

/** Contas a pagar informadas na posição de saldos (vencidas + a vencer), ou null. */
export function aPagarDosSaldos(conteudo: unknown): number | null {
  if (!ehObjeto(conteudo)) return null;
  const partes = ["valorVencidoTotal", "valorAVencerTotal"].map((k) => numero(conteudo[k]));
  return partes.every((p) => p === null)
    ? null
    : r2(partes.reduce<number>((s, p) => s + (p ?? 0), 0));
}

/** Os títulos em aberto do lote fecham com o "a pagar" da posição de saldos?
 *  null quando falta um dos lados (sem saldos, sem leitura de títulos ou tipo com erro).
 *  A janela de títulos é ±1 ano: título vencido há mais tempo faz não fechar. */
export function titulosConferemComSaldos(lote: LoteCapal): boolean | null {
  const erros = lote.coleta.erros_por_tipo ?? {};
  if (!lote.titulos_pagar || erros["titulos_pagar"] || erros["saldos"]) return null;
  const saldos = lote.documentos.filter((d) => d.tipo === "saldos" && d.conteudo_json != null);
  const informado = saldos.length
    ? aPagarDosSaldos(saldos[saldos.length - 1]!.conteudo_json)
    : null;
  if (informado === null) return null;
  const pendente = r2(
    lote.titulos_pagar.titulos.reduce((s, t) => s + (decimal(t.pendente) ?? 0), 0),
  );
  return Math.abs(pendente - informado) < 0.005;
}

/** Recusas de senha seguidas que pausam a conta. Uma basta: repetir a senha errada
 *  todo dia pode bloquear o acesso do cooperado na CAPAL (achado 13 do ZamRev). */
export const LIMITE_RECUSAS_LOGIN = 1;

/** O que gravar na conta depois do lote: null quando nada muda. */
export function contagemDeRecusas(
  recusasAntes: number,
  lote: LoteCapal,
): { recusas_login: number; pausar: boolean } | null {
  if (lote.coleta.senha_recusada) {
    const recusas = recusasAntes + 1;
    return { recusas_login: recusas, pausar: recusas >= LIMITE_RECUSAS_LOGIN };
  }
  // login passou (veio documento): zera a contagem
  if (recusasAntes > 0 && lote.documentos.length) return { recusas_login: 0, pausar: false };
  return null;
}

/** Situação final: falha de gravação rebaixa a coleta para parcial. */
export function statusFinal(status: StatusColeta, errosDeGravacao: number): StatusColeta {
  if (status === "concluida" && errosDeGravacao > 0) return "parcial";
  return status;
}
