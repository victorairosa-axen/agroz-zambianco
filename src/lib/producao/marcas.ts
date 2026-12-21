// Marca das células preenchidas por sugestão na grade de Produção.
//
// Sem JSX e sem banco. A marca diz "este valor é do sistema, a pessoa não digitou",
// e é ela que permite trocar o valor quando o que lhe deu origem muda. Sem marca,
// a célula é da pessoa (ou já estava gravada) e ninguém mexe.

import { celulaVazia, normalizar, soVazios } from "./sugestoes";

export interface Marca {
  /** De onde veio (nome do produto), para a dica da célula. */
  origem: string;
  /** Valor sugerido, como aparece na célula. Vazio: sem histórico para sugerir. */
  valor: string;
  /** Último valor que o banco tem para a célula. Diferente de `valor` = falta gravar. */
  gravado: string;
  /** Produto e fornecedor usados na conta (só nas células dependentes). */
  base?: string;
  /** Fornecedor e data de onde saiu o valor; aparece embaixo da célula com "sugerido". */
  detalhe?: string | undefined;
  /** Alerta curto mostrado na célula (ex.: "já passou"). */
  aviso?: string | undefined;
  /** A pessoa está digitando por cima e ainda não saiu da célula. */
  mexida?: boolean;
}

type Valores = Record<string, string | undefined>;

/** A célula ainda mostra o que foi sugerido. A sugestão vazia aparece na tela como
 *  "—" ou "0,00" depois de gravada. */
export function aindaVale(m: Marca, atual: string | undefined): boolean {
  if (m.mexida) return false;
  return (atual ?? "").trim() === m.valor || (!m.valor && celulaVazia(atual, true));
}

/** Célula cujo valor sugerido depende de outras da mesma linha
 *  (vencimento: depende do produto e do fornecedor). */
export interface Dependente {
  chave: string;
  de: readonly string[];
  calcular: (atuais: Valores) => Pick<Marca, "valor" | "origem" | "aviso" | "detalhe">;
}

/** Produto e fornecedor usados na conta: mudou um deles, a conta é refeita. */
export const baseDaConta = (dep: Dependente, valor: (chave: string) => string | undefined) =>
  dep.de.map((c) => normalizar(valor(c))).join("|");

/** O que o último uso de um produto propõe para a linha. */
export interface Proposta {
  /** nome do produto */
  origem: string;
  valores: Record<string, string>;
  /** fornecedor e data de cada valor, nas células que mostram de onde veio */
  detalhes?: Record<string, string>;
}

/** Marca da célula dependente para os valores atuais da linha.
 *
 *  - Ainda é sugestão: refaz a conta quando produto ou fornecedor mudaram; sem
 *    histórico, fica vazia (e continua sugestão, para o próximo par).
 *  - Digitada pela pessoa, ou já gravada sem vir de sugestão: `undefined`, não mexe.
 *  - `aceitou`: a pessoa acabou de aceitar um produto da lista. Só aí uma célula
 *    vazia passa a ser sugestão. */
export function marcaDependente(
  dep: Dependente,
  atuais: Valores,
  marca: Marca | undefined,
  aceitou?: { gravado: string },
): Marca | undefined {
  const atual = (atuais[dep.chave] ?? "").trim();
  const base = baseDaConta(dep, (c) => atuais[c]);
  const sugestao = marca && aindaVale(marca, atual) ? marca : undefined;
  if (!sugestao && !(aceitou && celulaVazia(atual))) return undefined;
  if (sugestao?.base === base) return sugestao;
  return { ...dep.calcular(atuais), gravado: sugestao?.gravado ?? aceitou?.gravado ?? "", base };
}

/** Refaz as sugestões de uma linha. Devolve só as marcas que mudam (`undefined` =
 *  deixou de ser sugestão) e os valores da linha já com elas.
 *
 *  - `proposta`: o último uso do produto que está na linha. O que ainda é sugestão do
 *    produto anterior passa a ser a do novo; sem histórico, fica vazio.
 *  - `aceitou`: a pessoa acabou de aceitar o produto da lista; só aí as células vazias
 *    são preenchidas.
 *  - O que a pessoa digitou ou escolheu não tem marca, e por isso nunca muda. */
export function refazerSugestoes({
  marcas,
  atuais,
  proposta,
  dependente,
  aceitou,
}: {
  marcas: Record<string, Marca | undefined>;
  atuais: Record<string, string>;
  proposta?: Proposta | undefined;
  dependente?: Dependente | undefined;
  aceitou?: { gravado: (chave: string) => string; numericas: ReadonlySet<string> } | undefined;
}): { mudam: Record<string, Marca | undefined>; valores: Record<string, string> } {
  const mudam: Record<string, Marca | undefined> = {};
  const valores = { ...atuais };
  const por = (chave: string, valor: string, gravado: string) => {
    mudam[chave] = {
      origem: proposta!.origem,
      valor,
      gravado,
      detalhe: valor ? proposta!.detalhes?.[chave] : undefined,
    };
    valores[chave] = valor;
  };
  if (proposta) {
    for (const [chave, m] of Object.entries(marcas)) {
      if (!m || chave === dependente?.chave || !aindaVale(m, atuais[chave])) continue;
      if (normalizar(m.origem) === normalizar(proposta.origem)) continue;
      por(chave, proposta.valores[chave] ?? "", m.gravado);
    }
    if (aceitou)
      for (const [chave, v] of Object.entries(
        soVazios(valores, proposta.valores, aceitou.numericas),
      ))
        por(chave, v, marcas[chave]?.gravado ?? aceitou.gravado(chave));
  }
  if (dependente) {
    const k = dependente.chave;
    const nova = marcaDependente(
      dependente,
      valores,
      marcas[k],
      aceitou && { gravado: aceitou.gravado(k) },
    );
    if (nova !== marcas[k]) {
      mudam[k] = nova;
      if (nova) valores[k] = nova.valor;
    }
  }
  return { mudam, valores };
}

/** A sugestão ainda não chegou ao banco. */
export const faltaGravar = (m: Marca | undefined): m is Marca =>
  !!m && !m.mexida && m.valor !== m.gravado;
