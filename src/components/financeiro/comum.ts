// ---------- tipos ----------

export interface ExtratoRow {
  id: string;
  data: string;
  historico: string | null;
  fornecedor: string | null;
  valor: string | number;
  tipo: "entrada" | "saida";
  categoria: string | null;
  observacao: string | null;
  origem: string;
  conta_id?: string | null;
}
export interface PrevisaoRow {
  grupo: string;
  natureza: string | null;
  meses: number[];
}
export interface CapalRow {
  matricula: string;
  meses: number[];
}
export interface FinanciamentoRow {
  banco: string;
  titulo: string;
  item: string | null;
  valor_contrato: string | number;
  dia_base: string | null;
  mes_primeira_parcela: number | null;
  prazo: string | null;
  parcelas: Record<string, number>;
}
export interface RegraRow {
  contem: string;
  categoria: string;
  acertos?: number;
}
export interface ImportacaoRow {
  id: string;
  arquivo_nome: string | null;
  total_registros: number;
  importados: number;
  erros: number;
  created_at: string;
  detalhes: Record<string, unknown> | null;
  duplicados?: number;
  modulo?: string | null;
  destino?: string | null;
  matricula?: string | null;
  usuario?: string | null;
  status?: string | null;
}
export interface CompraRow {
  grupo: string;
  valor: string | number;
  estouro: boolean;
}
export interface DadosFluxo {
  ano: number;
  meses: string[];
  categorias: string[];
  contas_bancarias: { id: string; nome: string }[];
  extrato: ExtratoRow[];
  previsao: PrevisaoRow[];
  capal: CapalRow[];
  financiamentos: FinanciamentoRow[];
  regras: RegraRow[];
  importacoes: ImportacaoRow[];
  compras: CompraRow[];
}

// ---------- helpers ----------

// Ano de referência do fluxo de caixa (dados, matrizes e rótulos).
export const ANO_REF = new Date().getFullYear();

// Cores da tela: os mesmos valores dos tokens de src/styles.css (redesign, onda 1).
// Ficam em hexadecimal porque gráficos e mapas recebem a cor por atributo.
export const C = {
  fundo: "#F4F2ED",
  tinta: "#1C1917",
  borda: "#E3DFD7",
  bordaSuave: "#EEEAE3",
  cinza: "#857D73",
  cinzaEscuro: "#4A443E",
  verde: "#3D7A4F",
  verdeSuave: "#CFE0D3",
  vermelho: "#B94040",
  ambar: "#A8641C",
  ambarClaro: "#E0A64B",
  azul: "#2C5F8A",
  cartao: "#fff",
  campo: "#FAF9F6",
};
// números e títulos: Space Grotesk com algarismos tabulares (token --font-mono)
export const mono = "var(--font-mono)";
export const th: React.CSSProperties = {
  textAlign: "left",
  padding: "10px 10px",
  fontSize: 9,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  color: C.cinza,
  fontWeight: 600,
};
export const cardStyle: React.CSSProperties = {
  background: C.cartao,
  border: `1px solid ${C.borda}`,
  borderRadius: 14,
  overflow: "hidden",
};
export const h2Style: React.CSSProperties = {
  margin: "0 0 3px",
  fontSize: 13,
  fontWeight: 700,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
};
export const subStyle: React.CSSProperties = { margin: 0, fontSize: 11, color: C.cinza };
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
export const dataBr = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
export const parseValorBr = (s: string) =>
  Number(
    String(s)
      .replace(/\./g, "")
      .replace(",", ".")
      .replace(/[^0-9.-]/g, ""),
  ) || 0;

export const MAP_GRUPO: Record<string, string[]> = {
  CAPAL: ["DEFENSIVOS E INSUMOS"],
  REVENDAS: [],
  FUNCIONARIOS: ["FUNCIONARIOS"],
  RETIRADAS: ["RETIRADAS"],
  ARRENDOS: ["ARRENDO"],
};

export const ABAS: [string, string][] = [
  ["geral", "Visão geral"],
  ["extrato", "Extrato e classificação"],
  ["pagar", "Contas a pagar"],
  ["receber", "Contas a receber"],
  ["capal", "CAPAL"],
  ["orcamento", "Orçamentos"],
  ["financ", "Financiamentos"],
  ["notas", "Notas fiscais"],
  ["import", "Importações"],
];
export const TITULOS: Record<string, string> = {
  geral: "Fluxo de caixa e contas",
  extrato: "Extrato e classificação",
  pagar: "Contas a pagar",
  receber: "Contas a receber",
  capal: "CAPAL — conta movimento e títulos",
  orcamento: "Orçamentos",
  financ: "Financiamentos",
  notas: "Notas fiscais",
  import: "Importações",
};
