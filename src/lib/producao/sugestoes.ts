// Autocompletar da grade de aplicações (Produção › Orçamento e preparo).
//
// Sem JSX e sem banco de propósito: o servidor usa `montarReferencias` para
// resumir o que já foi lançado em producao_aplicacoes (todas as safras), e a
// tela usa o resto para filtrar no navegador a cada tecla, sem nova consulta.

import { formatDataBR } from "@/lib/utils";

/** Colunas de texto da grade que ganham sugestão. */
export const COLUNAS_SUGERIDAS = [
  "ingrediente_ativo",
  "nome_comercial",
  "empresa",
  "unidade_medida",
] as const;
export type ColunaSugerida = (typeof COLUNAS_SUGERIDAS)[number];

/** Quantas sugestões a lista mostra, no máximo. */
export const MAX_SUGESTOES = 8;

/** Quantos últimos preços de cada produto a tela oferece para escolher. */
export const MAX_PRECOS = 3;

/** Um valor já usado numa coluna: quantas vezes e quando foi a última. */
export interface ValorUsado {
  valor: string;
  usos: number;
  /** aaaa-mm-dd da aplicação mais recente que usou o valor (ou do lançamento). */
  ultimo: string | null;
}

/** Um preço já lançado para o produto, com quem vendeu e quando. */
export interface PrecoUsado {
  preco: number;
  empresa: string | null;
  /** aaaa-mm-dd da aplicação; sem ela a tela diz "sem data" */
  data: string | null;
  unidade_medida: string | null;
}

/** O último uso de um produto: o que preencher nas células vazias da linha. */
export interface UltimoUso {
  nome_comercial: string;
  ingrediente_ativo: string | null;
  unidade_medida: string | null;
  empresa: string | null;
  /** preço da aplicação mais recente com preço informado (maior que zero) */
  preco: number | null;
  /** últimos preços, do mais recente para o mais antigo; o primeiro é `preco` */
  precos: PrecoUsado[];
}

export interface Referencias {
  valores: Record<ColunaSugerida, ValorUsado[]>;
  /** último uso por produto, pela chave normalizada do nome comercial */
  produtos: Record<string, UltimoUso>;
}

/** Uma linha de producao_aplicacoes, só com o que a referência usa. */
export interface LinhaAplicacao {
  nome_comercial?: string | null;
  ingrediente_ativo?: string | null;
  unidade_medida?: string | null;
  empresa?: string | null;
  preco?: number | string | null;
  data_aplicacao?: string | null;
  created_at?: string | null;
}

/** Item mostrado na lista de sugestões. */
export interface Sugestao {
  valor: string;
  /** texto miúdo à direita (ex.: princípio ativo e preço do produto) */
  detalhe?: string;
}

/** Ignora maiúsculas, acentos e espaços repetidos. */
export function normalizar(texto: string | null | undefined): string {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const limpo = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

/** aaaa-mm-dd de uma data que serve para comparar. Ano digitado errado (ex.: 0202)
 *  conta como sem data. */
export function dataUtil(v: unknown): string | null {
  const data = limpo(v).slice(0, 10);
  return data >= "2000-01-01" ? data : null;
}

type ComData = Pick<LinhaAplicacao, "data_aplicacao" | "created_at">;

/** Data do uso: a da aplicação; sem ela, a do lançamento. */
const dataDoUso = (l: ComData) => dataUtil(l.data_aplicacao) ?? dataUtil(l.created_at);

/** Da mais recente para a mais antiga, pela data da aplicação; a do lançamento
 *  desempata. Quem não tem data de aplicação vem depois de quem tem: a linha
 *  copiada de outra gleba entra sem data e com o preço da origem, e não pode
 *  passar na frente do preço da última aplicação. */
export function maisRecentePrimeiro<T extends ComData>(linhas: T[]): T[] {
  const chave = (l: T) => {
    const data = dataUtil(l.data_aplicacao);
    return `${data ? 1 : 0}|${data ?? ""}|${limpo(l.created_at)}`;
  };
  return linhas
    .map((l) => ({ l, k: chave(l) }))
    .sort((a, b) => (a.k < b.k ? 1 : a.k > b.k ? -1 : 0))
    .map(({ l }) => l);
}

const centavos = (v: unknown) => Math.round(Number(v ?? 0) * 100);
const unidade = (v: string | null | undefined) => normalizar(v).replace(/s$/, "");
/** Sem unidade de um dos lados não dá para dizer que é outra. */
const outraUnidade = (a: string | null | undefined, b: string | null | undefined) =>
  !!unidade(a) && !!unidade(b) && unidade(a) !== unidade(b);
const mesmoPreco = (a: PrecoUsado, b: PrecoUsado) =>
  centavos(a.preco) === centavos(b.preco) &&
  normalizar(a.empresa) === normalizar(b.empresa) &&
  unidade(a.unidade_medida) === unidade(b.unidade_medida);

/** Resume as aplicações já lançadas em valores distintos por coluna e no
 *  último uso de cada produto. Roda no servidor; o navegador recebe só o resumo. */
export function montarReferencias(linhas: LinhaAplicacao[]): Referencias {
  // da mais recente para a mais antiga: o primeiro visto é o último uso
  const ordenadas = maisRecentePrimeiro(linhas);

  const valores = {} as Record<ColunaSugerida, ValorUsado[]>;
  for (const coluna of COLUNAS_SUGERIDAS) {
    const porChave = new Map<string, ValorUsado>();
    for (const l of ordenadas) {
      const valor = limpo(l[coluna]);
      const chave = normalizar(valor);
      if (!chave) continue;
      const atual = porChave.get(chave);
      if (atual) atual.usos += 1;
      // a grafia mostrada é a do uso mais recente
      else porChave.set(chave, { valor, usos: 1, ultimo: dataDoUso(l) });
    }
    valores[coluna] = [...porChave.values()];
  }

  const produtos: Record<string, UltimoUso> = {};
  for (const l of ordenadas) {
    const nome = limpo(l.nome_comercial);
    const chave = normalizar(nome);
    if (!chave) continue;
    const uso = (produtos[chave] ??= {
      nome_comercial: nome,
      ingrediente_ativo: null,
      unidade_medida: null,
      empresa: null,
      preco: null,
      precos: [],
    });
    // cada campo vem do uso mais recente que o tem preenchido
    uso.ingrediente_ativo ??= limpo(l.ingrediente_ativo) || null;
    uso.unidade_medida ??= limpo(l.unidade_medida) || null;
    uso.empresa ??= limpo(l.empresa) || null;
    const preco = Number(l.preco);
    if (Number.isFinite(preco) && preco > 0 && uso.precos.length < MAX_PRECOS) {
      uso.preco ??= preco;
      const usado: PrecoUsado = {
        preco,
        empresa: limpo(l.empresa) || null,
        data: dataUtil(l.data_aplicacao),
        unidade_medida: limpo(l.unidade_medida) || null,
      };
      // o mesmo preço do mesmo fornecedor aparece uma vez só, na data mais recente
      if (!uso.precos.some((p) => mesmoPreco(p, usado))) uso.precos.push(usado);
    }
  }
  return { valores, produtos };
}

/** Ordem da lista: começa com o que foi digitado antes de contém; dentro de
 *  cada grupo, mais usado e depois mais recente; empate em ordem alfabética. */
export function filtrarSugestoes(
  valores: ValorUsado[],
  digitado: string,
  limite = MAX_SUGESTOES,
): ValorUsado[] {
  const busca = normalizar(digitado);
  if (!busca) return [];
  const comeca: ValorUsado[] = [];
  const contem: ValorUsado[] = [];
  for (const v of valores) {
    const n = normalizar(v.valor);
    if (n.startsWith(busca)) comeca.push(v);
    else if (n.includes(busca)) contem.push(v);
  }
  const ordem = (a: ValorUsado, b: ValorUsado) =>
    b.usos - a.usos ||
    (b.ultimo ?? "").localeCompare(a.ultimo ?? "") ||
    a.valor.localeCompare(b.valor, "pt-BR");
  return [...comeca.sort(ordem), ...contem.sort(ordem)].slice(0, limite);
}

/** Divide o valor em [antes, trecho digitado, depois] para destacar o trecho na
 *  lista, sem olhar maiúscula nem acento. Sem achado: [valor, "", ""]. */
export function trechoDestacado(valor: string, digitado: string): [string, string, string] {
  const busca = normalizar(digitado);
  const letras = [...valor];
  let texto = "";
  const inicio: number[] = [];
  for (const c of letras) {
    inicio.push(texto.length);
    texto += normalizar(c) || (c.trim() ? "" : " ");
  }
  const i = busca ? texto.indexOf(busca) : -1;
  if (i < 0) return [valor, "", ""];
  const a = inicio.findIndex((p) => p >= i);
  let b = inicio.findIndex((p) => p >= i + busca.length);
  if (b < 0) b = letras.length;
  return [letras.slice(0, a).join(""), letras.slice(a, b).join(""), letras.slice(b).join("")];
}

/** O que a tecla faz com a lista de sugestões aberta (`n` itens).
 *  `null`: a lista não interfere e a tecla segue o comportamento normal da grade. */
export type AcaoLista = "aceitar-e-seguir" | "aceitar" | "fechar" | "descer" | "subir";

export function acaoDaTecla(tecla: string, shift: boolean, n: number): AcaoLista | null {
  if (n <= 0) return null;
  if (tecla === "Tab") return shift ? null : "aceitar-e-seguir";
  if (tecla === "Enter") return "aceitar";
  if (tecla === "Escape") return "fechar";
  if (tecla === "ArrowDown") return "descer";
  if (tecla === "ArrowUp") return "subir";
  return null;
}

/** Item destacado depois de ↑/↓ (dá a volta nas pontas). */
export function moverDestaque(ativo: number, n: number, passo: 1 | -1): number {
  if (n <= 0) return 0;
  return (((ativo + passo) % n) + n) % n;
}

/** Valor aceito: o destacado; sem destaque válido, o primeiro. */
export function itemAceito<T>(itens: T[], ativo: number): T | undefined {
  return itens[ativo >= 0 && ativo < itens.length ? ativo : 0];
}

/** A célula conta como vazia: sem texto ou, nas colunas numéricas, zero. */
export function celulaVazia(texto: string | null | undefined, numerica = false): boolean {
  const t = String(texto ?? "").trim();
  if (!t || t === "—") return true;
  if (!numerica) return false;
  const n = Number(t.replace(/R\$|\s|\./g, "").replace(",", "."));
  return Number.isFinite(n) && n === 0;
}

/** Dos valores propostos, só os que caem em célula vazia: nunca sobrescreve
 *  o que a pessoa digitou. `numericas` diz quais chaves tratam zero como vazio. */
export function soVazios(
  atuais: Record<string, string | null | undefined>,
  propostos: Record<string, string>,
  numericas: ReadonlySet<string> = new Set(),
): Record<string, string> {
  const fica: Record<string, string> = {};
  for (const [chave, valor] of Object.entries(propostos)) {
    if (!String(valor ?? "").trim()) continue;
    if (celulaVazia(atuais[chave], numericas.has(chave))) fica[chave] = valor;
  }
  return fica;
}

const precoBr = (v: number) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** O que o último uso do produto propõe para a linha (antes de filtrar os vazios). */
export function propostaDoProduto(uso: UltimoUso | undefined): Record<string, string> {
  if (!uso) return {};
  const p: Record<string, string> = {};
  if (uso.ingrediente_ativo) p["ingrediente_ativo"] = uso.ingrediente_ativo;
  if (uso.unidade_medida) p["unidade_medida"] = uso.unidade_medida;
  if (uso.empresa) p["empresa"] = uso.empresa;
  if (uso.preco !== null && uso.preco > 0) p["preco"] = precoBr(uso.preco);
  return p;
}

/** De onde veio um valor sugerido, em texto curto: "REVENDA · 20/12/2026". */
export function origemDoUso(uso: Pick<PrecoUsado, "empresa" | "data">): string {
  return [uso.empresa, uso.data ? formatDataBR(uso.data) : "sem data"].filter(Boolean).join(" · ");
}

/** O último preço do produto, só quando é diferente do preço da linha: é a outra
 *  opção da prévia ao copiar. Unidade diferente não se compara. */
export function ultimoPrecoDiferente(
  linha: Pick<LinhaAplicacao, "nome_comercial" | "preco" | "unidade_medida">,
  ref: Referencias | undefined,
): PrecoUsado | null {
  const ultimo = ref?.produtos[normalizar(linha.nome_comercial)]?.precos[0];
  if (!ultimo || outraUnidade(linha.unidade_medida, ultimo.unidade_medida)) return null;
  // compara no que a tela mostra (centavos)
  return centavos(linha.preco) === centavos(ultimo.preco) ? null : ultimo;
}

/** Últimos preços do produto para escolher na grade. A unidade só aparece quando
 *  não é a da linha, para ninguém trocar litro por quilo sem ver. */
export function opcoesDePreco(
  ref: Referencias | undefined,
  linha: Pick<LinhaAplicacao, "nome_comercial" | "unidade_medida">,
): Sugestao[] {
  const precos = ref?.produtos[normalizar(linha.nome_comercial)]?.precos ?? [];
  return precos.map((p) => ({
    valor: precoBr(p.preco),
    detalhe:
      (p.unidade_medida && unidade(p.unidade_medida) !== unidade(linha.unidade_medida)
        ? `por ${p.unidade_medida} · `
        : "") + origemDoUso(p),
  }));
}

/** Lista pronta para a grade: valores filtrados e, no Produto, um detalhe do último uso. */
export function sugestoesPara(
  ref: Referencias | undefined,
  coluna: string,
  digitado: string,
): Sugestao[] {
  if (!ref || !(COLUNAS_SUGERIDAS as readonly string[]).includes(coluna)) return [];
  const achados = filtrarSugestoes(ref.valores[coluna as ColunaSugerida] ?? [], digitado);
  return achados.map((v) => {
    if (coluna !== "nome_comercial") return { valor: v.valor };
    const uso = ref.produtos[normalizar(v.valor)];
    const partes = [
      uso?.ingrediente_ativo,
      uso?.preco
        ? `R$ ${precoBr(uso.preco)}${uso.unidade_medida ? `/${uso.unidade_medida}` : ""}`
        : null,
    ].filter(Boolean);
    return partes.length ? { valor: v.valor, detalhe: partes.join(" · ") } : { valor: v.valor };
  });
}
