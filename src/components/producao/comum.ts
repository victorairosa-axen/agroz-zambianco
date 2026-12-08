import { C } from "@/components/producao/grade";
import type { Tom } from "@/visual";
import type { Produtor } from "@/lib/producao/produtores";

// ---------- tipos ----------

export interface SafraResumo {
  id: string;
  codigo: string;
  tipo: string;
  cultura_principal: string | null;
  ano_inicio: number | null;
  ano_fim: number | null;
  status: "planejamento" | "em_andamento" | "finalizada";
  glebas: number;
  area_ha: string | number;
  area_alq: string | number;
  custo_total: string | number;
  custo_ha: string | number;
  custo_alq: string | number;
  kg_colhidos: string | number;
  viagens: number;
  kg_por_ha: string | number;
  frete_total: string | number;
}
export interface Gleba {
  id: string;
  codigo: string;
  imovel: string;
  talhao: string | null;
  area_ha: string | number;
  area_alq: string | number;
  especie: string | null;
  cultivar: string | null;
  proposito: string | null;
  custo_total: string | number;
  custo_ha: string | number;
  custo_alq: string | number;
  custo_total_planilha: string | number | null;
  divergencia_planilha: string | number;
  qtd_aplicacoes: number;
  passadas: number;
  // dono da gleba (vazio até a migration `produtores` ser aplicada)
  produtor_id?: string | null;
  produtor_nome?: string | null;
}
export interface Aplicacao {
  id: string;
  gleba_id: string;
  aplicacao: number | null;
  data_aplicacao: string | null;
  ingrediente_ativo: string | null;
  nome_comercial: string | null;
  preco: string | number;
  unidade_medida: string | null;
  dose_ha: string | number;
  preco_ha: string | number;
  total_ha: string | number;
  empresa: string | null;
  vencimento: string | null;
  status: string;
}
export interface Produtividade {
  gleba_id: string;
  codigo: string;
  imovel: string;
  talhao: string | null;
  cultivar: string | null;
  area_ha: string | number;
  kg_colhidos: string | number;
  viagens: number;
  kg_por_ha: string | number;
  sacas_por_alqueire: string | number;
}
export interface Romaneio {
  id: string;
  viagem: number | null;
  data: string;
  cultura: string | null;
  proposito: string | null;
  peso_bruto: string | number;
  peso_liquido: string | number;
  umidade: string | number | null;
  placa: string | null;
  motorista: string | null;
  gleba_codigo: string | null;
  cultivar: string | null;
  imovel: string | null;
  destino: string | null;
  romaneio: string | null;
}
export interface Frete {
  id: string;
  placa: string;
  motorista: string | null;
  pesos_por_cultura: Record<string, number>;
  peso_total: string | number;
  toneladas: string | number;
  valor_tonelada: string | number;
  valor_total: string | number;
}
export interface Vencimento {
  vencimento: string;
  ano: number;
  mes: number;
  empresa: string;
  valor: string | number;
  itens: number;
  valor_pago: string | number | null;
}
export interface DadosProducao {
  safra: SafraResumo;
  meses: string[];
  glebas: Gleba[];
  aplicacoes: Aplicacao[];
  produtividade: Produtividade[];
  colheita: Romaneio[];
  frete: Frete[];
  cronograma: Vencimento[];
  cronograma_matriz: { ano: number; meses: number[]; total: number }[];
  por_insumo: { ingrediente_ativo: string; valor: number; itens: number; produtos: string[] }[];
  por_fornecedor: { empresa: string; valor: number; itens: number; pago: number }[];
  por_passada: { aplicacao: number; valor: number; itens: number }[];
  por_imovel: {
    imovel: string;
    area_ha: number;
    custo_total: number;
    glebas: number;
    kg_colhidos: number;
  }[];
  // produtores cadastrados (todas as safras) e o filtro que veio aplicado
  produtores?: Produtor[];
  produtor_filtro?: string;
}

// ---------- helpers (tokens do redesign; mesma linguagem do Financeiro) ----------

export const th: React.CSSProperties = {
  textAlign: "left",
  padding: "10px 10px",
  fontSize: 10,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "var(--ink-3)",
  fontWeight: 650,
  whiteSpace: "nowrap",
};
export const cardStyle: React.CSSProperties = {
  background: C.cartao,
  border: "1px solid var(--sup-borda, #E3DFD7)",
  borderRadius: 16,
  overflow: "hidden",
};
export const h2Style: React.CSSProperties = {
  margin: "0 0 3px",
  fontFamily: "var(--font-display)",
  fontSize: 15,
  fontWeight: 600,
  letterSpacing: "-0.005em",
};
export const subStyle: React.CSSProperties = { margin: 0, fontSize: 12, color: "var(--ink-3)" };
/** Linha de tabela comum (só leitura). */
export const linhaStyle = { borderTop: "1px solid var(--sup-linha, #F1EDE6)" };
/** Rótulo pequeno de campo (Safra, Imóvel, Ano...). */
export const rotuloCampo = "texto-micro font-semibold uppercase tracking-[0.08em] text-ink-3";
export const seloStyle = (bg: string, cor: string): React.CSSProperties => ({
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  padding: "4px 9px",
  borderRadius: 99,
  background: bg,
  color: cor,
  whiteSpace: "nowrap",
});
export const inputStyle: React.CSSProperties = {
  height: 38,
  padding: "0 11px",
  border: "1px solid var(--border-strong)",
  borderRadius: 10,
  background: "var(--surface)",
  fontSize: 13,
  color: C.tinta,
};

export const fmt = (v: number | string | null | undefined, dec = 2) => {
  const num = Number(v);
  if (v === null || v === undefined || v === "" || isNaN(num)) return "—";
  return num.toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
};
export const compact = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "M";
  if (a >= 1e3) return (v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + "k";
  return fmt(v, 0);
};
export const dataBr = (iso: string | null) =>
  iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—";
export const num = (v: string | number | null | undefined) => Number(v ?? 0) || 0;

export const SACA_KG = 60;

export const STATUS_SELO: Record<string, { label: string; bg: string; cor: string; tom: Tom }> = {
  planejamento: { label: "Planejamento", bg: "#EAF1F7", cor: C.azul, tom: "neutro" },
  em_andamento: { label: "Em andamento", bg: "#E6F0E8", cor: C.verde, tom: "accent" },
  finalizada: { label: "Finalizada", bg: "#E3F0E7", cor: "#2F6F4E", tom: "ok" },
};
export const SELO_PADRAO = STATUS_SELO["planejamento"]!;

// como cada campo editável é convertido antes de ir para a API
export const NUMERICOS = new Set([
  "area_ha",
  "area_alq",
  "preco",
  "dose_ha",
  "peso_bruto",
  "peso_liquido",
  "umidade",
]);
export const INTEIROS = new Set(["aplicacao", "viagem"]);
export const DATAS = new Set(["data_aplicacao", "vencimento", "data"]);
export const MAIUSCULOS = new Set([
  "codigo",
  "imovel",
  "especie",
  "cultivar",
  "proposito",
  "empresa",
  "ingrediente_ativo",
  "nome_comercial",
  "unidade_medida",
  "placa",
  "motorista",
  "gleba_codigo",
  "destino",
  "cultura",
]);

export const ABAS: [string, string][] = [
  ["geral", "Visão geral"],
  ["planejamento", "Planejamento"],
  ["orcamento", "Orçamento e preparo"],
  ["coleta", "Coleta"],
  ["frete", "Frete"],
  ["capal", "Grãos CAPAL"],
  ["cronograma", "Cronograma financeiro"],
  ["import", "Importações"],
];
export const TITULOS: Record<string, string> = {
  geral: "Safras e resultado",
  planejamento: "Planejamento por gleba",
  orcamento: "Orçamento e preparo",
  coleta: "Coleta e produtividade",
  frete: "Frete da colheita",
  capal: "Grãos na CAPAL",
  cronograma: "Cronograma financeiro da safra",
  import: "Importações",
};
/** Série de verdes (escala de calor dos tokens): verde é a única cor de destaque. */
export const paleta = [
  "var(--accent)",
  "var(--heat-3)",
  "var(--heat-2)",
  "var(--accent-ink-2)",
  "var(--heat-4)",
  "var(--heat-1)",
  "var(--ink-4)",
];
