/** Regras do estoque feito com as compras da CAPAL (pedido do cliente em 21/12/2026).
 *
 *  Tudo o que pode mudar por decisão do cliente mora AQUI: que grupo de item é
 *  agrícola, o que cada natureza de operação faz, as categorias da loja e a
 *  conversão das unidades. Sem servidor nem React. */

// ---------- grupo do item (codGrItemMat) ----------

/** Começo do código do grupo que é estoque agrícola: 1xx (defensivo, adubo,
 *  semente) e 45x (semente de soja). O resto é compra da loja. */
export const GRUPOS_AGRICOLAS = ["1", "45"] as const;

export const ehGrupoAgricola = (grupo: string): boolean =>
  GRUPOS_AGRICOLAS.some((g) => grupo.startsWith(g));

/** Categorias da loja. A CAPAL manda o nome do grupo vazio: os rótulos saíram dos
 *  itens de cada grupo. `criacao` marca o gasto com os animais. */
export const CATEGORIAS_LOJA = [
  {
    id: "racao",
    rotulo: "Ração e nutrição animal",
    criacao: true,
    grupos: ["201", "208", "302", "324", "333", "358"],
  },
  {
    id: "veterinaria",
    rotulo: "Veterinária",
    criacao: true,
    grupos: ["613", "631", "632", "633", "635", "652", "660"],
  },
  { id: "epi", rotulo: "EPI", criacao: false, grupos: ["608"] },
  { id: "limpeza", rotulo: "Limpeza", criacao: false, grupos: ["607", "646", "648"] },
  {
    id: "ferramentas",
    rotulo: "Ferramentas e utilidades",
    criacao: false,
    grupos: ["602", "604", "606", "627", "629", "637", "638", "639"],
  },
  { id: "pragas", rotulo: "Controle de pragas", criacao: false, grupos: ["670"] },
  { id: "alimentos", rotulo: "Alimentos", criacao: false, grupos: ["661", "671", "672"] },
  { id: "outros", rotulo: "Outros da loja", criacao: false, grupos: [] },
] as const;

export type CategoriaLoja = (typeof CATEGORIAS_LOJA)[number]["id"];

export const ehCategoriaLoja = (v: unknown): v is CategoriaLoja =>
  CATEGORIAS_LOJA.some((c) => c.id === v);

/** Grupo que ninguém classificou ainda cai em "Outros da loja", nunca some. */
export const categoriaDoGrupo = (grupo: string): CategoriaLoja =>
  CATEGORIAS_LOJA.find((c) => (c.grupos as readonly string[]).includes(grupo))?.id ?? "outros";

// ---------- natureza da operação (natOper) ----------

export type Efeito =
  "entrada" | "devolucao" | "faturamento_futuro" | "entrega_futura" | "brinde" | "combustivel";

/** Os valores vêm sempre positivos da CAPAL: o sinal da devolução é dado aqui.
 *  Natureza fora desta lista não entra em conta nenhuma: aparece num aviso. */
export const NATUREZAS: Record<string, { rotulo: string; efeito: Efeito }> = {
  "5.160": { rotulo: "Compra", efeito: "entrada" },
  "1.216": { rotulo: "Devolução", efeito: "devolucao" },
  // compra faturada antes da entrega: a 5.922 é só a cobrança; quem entra no estoque é a
  // 5.117, quando o produto chega. Contar as duas dobraria a compra
  "5.922": { rotulo: "Faturado para entrega futura", efeito: "faturamento_futuro" },
  "5.117": { rotulo: "Entrega de compra futura", efeito: "entrega_futura" },
  "5.910": { rotulo: "Brinde", efeito: "brinde" },
  "5.656": { rotulo: "Combustível", efeito: "combustivel" },
};

/** "faturada": cobrada e ainda não entregue. Fora de todos os totais; vira "falta entregar". */
export type Destino = "agricola" | "loja" | "combustivel" | "brinde" | "faturada" | "desconhecida";

/** Para onde vai o item da nota e com que sinal. */
export function classificar(natureza: string, grupo: string): { destino: Destino; sinal: 1 | -1 } {
  const regra = NATUREZAS[natureza];
  if (!regra) return { destino: "desconhecida", sinal: 1 };
  if (regra.efeito === "brinde") return { destino: "brinde", sinal: 1 };
  if (regra.efeito === "combustivel") return { destino: "combustivel", sinal: 1 };
  if (regra.efeito === "faturamento_futuro") return { destino: "faturada", sinal: 1 };
  return {
    destino: ehGrupoAgricola(grupo) ? "agricola" : "loja",
    sinal: regra.efeito === "devolucao" ? -1 : 1,
  };
}

// ---------- unidades ----------

const UNIDADES: Record<string, { base: string; fator: number }> = {
  L: { base: "L", fator: 1 },
  LT: { base: "L", fator: 1 },
  LTS: { base: "L", fator: 1 },
  LITRO: { base: "L", fator: 1 },
  LITROS: { base: "L", fator: 1 },
  ML: { base: "L", fator: 0.001 },
  KG: { base: "KG", fator: 1 },
  KGS: { base: "KG", fator: 1 },
  G: { base: "KG", fator: 0.001 },
  GR: { base: "KG", fator: 0.001 },
  TN: { base: "KG", fator: 1000 },
  T: { base: "KG", fator: 1000 },
  TON: { base: "KG", fator: 1000 },
};

/** Unidade escrita → unidade do estoque (L ou KG) e quanto uma vale na outra.
 *  Unidade que não se converte sozinha (semente em "K", saco) fica como veio. */
export function unidadeBase(unidade: unknown): { base: string; fator: number } {
  const u = String(unidade ?? "")
    .trim()
    .toUpperCase()
    .replace(/\.$/, "");
  return UNIDADES[u] ?? { base: u || "?", fator: 1 };
}

/** A mesma unidade escrita de um jeito só: LT, LITRO e L viram "L"; T e TON viram "TN".
 *  É a primeira grafia da lista acima. */
export function unidadeOrigem(unidade: unknown): string {
  const { base, fator } = unidadeBase(unidade);
  const igual = Object.entries(UNIDADES).find(([, x]) => x.base === base && x.fator === fator);
  return igual?.[0] ?? base;
}

export const seConverteSozinha = (unidade: string): boolean => unidade === "L" || unidade === "KG";

// ---------- situação da aplicação ----------

/** Aplicação que já deu baixa. As outras (planejado, previsto) são o comprometido. */
export const STATUS_USADO = ["aplicado", "pago"] as const;

export const foiUsada = (status: unknown): boolean =>
  (STATUS_USADO as readonly string[]).includes(String(status ?? "").toLowerCase());
