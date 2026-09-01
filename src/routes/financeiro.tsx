// Financeiro — Fluxo de caixa e contas (port da tela Financeiro.dc.html)
// Abas: visão geral, extrato/classificação, contas a pagar (matriz + CAPAL),
// contas a receber, orçamentos, financiamentos, notas fiscais e importações.

import { useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import useSWR from "swr";
import { toast } from "sonner";
import { apiFetch, apiUpload } from "@/lib/api";

// ---------- tipos ----------

interface ExtratoRow {
  id: string;
  data: string;
  historico: string | null;
  fornecedor: string | null;
  valor: string | number;
  tipo: "entrada" | "saida";
  categoria: string | null;
  observacao: string | null;
  origem: string;
}
interface PrevisaoRow {
  grupo: string;
  natureza: string | null;
  meses: number[];
}
interface CapalRow {
  matricula: string;
  meses: number[];
}
interface FinanciamentoRow {
  banco: string;
  titulo: string;
  item: string | null;
  valor_contrato: string | number;
  dia_base: string | null;
  mes_primeira_parcela: number | null;
  prazo: string | null;
  parcelas: Record<string, number>;
}
interface RegraRow {
  contem: string;
  categoria: string;
  acertos?: number;
}
interface ImportacaoRow {
  id: string;
  arquivo_nome: string | null;
  total_registros: number;
  importados: number;
  erros: number;
  created_at: string;
  detalhes: Record<string, unknown> | null;
}
interface CompraRow {
  grupo: string;
  valor: string | number;
  estouro: boolean;
}
interface DadosFluxo {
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
const ANO_REF = new Date().getFullYear();

const C = {
  fundo: "#F7F6F2",
  tinta: "#1C1917",
  borda: "#E5E1DA",
  bordaSuave: "#EFEBE4",
  cinza: "#8A827A",
  cinzaEscuro: "#57504A",
  verde: "#3D7A4F",
  verdeSuave: "#C9D5C9",
  vermelho: "#B94040",
  ambar: "#C07B2A",
  ambarClaro: "#E0A64B",
  azul: "#2C5F8A",
  cartao: "#fff",
  campo: "#FBFAF7",
};
const mono = "var(--font-mono), 'IBM Plex Mono', monospace";
const th: React.CSSProperties = {
  textAlign: "left",
  padding: "10px 10px",
  fontSize: 9,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  color: C.cinza,
  fontWeight: 600,
};
const cardStyle: React.CSSProperties = {
  background: C.cartao,
  border: `1px solid ${C.borda}`,
  borderRadius: 14,
  overflow: "hidden",
};
const h2Style: React.CSSProperties = {
  margin: "0 0 3px",
  fontSize: 13,
  fontWeight: 700,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
};
const subStyle: React.CSSProperties = { margin: 0, fontSize: 11, color: C.cinza };
const seloStyle = (bg: string, cor: string): React.CSSProperties => ({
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

const fmt = (v: number | string | null | undefined, dec = 2) => {
  const num = Number(v);
  if (v === null || v === undefined || v === "" || isNaN(num)) return "—";
  return num.toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
};
const compact = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "M";
  if (a >= 1e3) return (v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + "k";
  return fmt(v, 0);
};
const dataBr = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
const parseValorBr = (s: string) =>
  Number(
    String(s)
      .replace(/\./g, "")
      .replace(",", ".")
      .replace(/[^0-9.-]/g, ""),
  ) || 0;

const MAP_GRUPO: Record<string, string[]> = {
  CAPAL: ["DEFENSIVOS E INSUMOS"],
  REVENDAS: [],
  FUNCIONARIOS: ["FUNCIONARIOS"],
  RETIRADAS: ["RETIRADAS"],
  ARRENDOS: ["ARRENDO"],
};

const ABAS: [string, string][] = [
  ["geral", "Visão geral"],
  ["extrato", "Extrato e classificação"],
  ["pagar", "Contas a pagar"],
  ["receber", "Contas a receber"],
  ["orcamento", "Orçamentos"],
  ["financ", "Financiamentos"],
  ["notas", "Notas fiscais"],
  ["import", "Importações"],
];
const TITULOS: Record<string, string> = {
  geral: "Fluxo de caixa e contas",
  extrato: "Extrato e classificação",
  pagar: "Contas a pagar",
  receber: "Contas a receber",
  orcamento: "Orçamentos",
  financ: "Financiamentos",
  notas: "Notas fiscais",
  import: "Importações",
};

// ---------- página ----------

export const Route = createFileRoute("/financeiro")({
  validateSearch: (search: Record<string, unknown>): { aba: string } => ({
    aba: typeof search["aba"] === "string" ? search["aba"] : "geral",
  }),
  component: FinanceiroFluxo,
});

function FinanceiroFluxo() {
  const navigate = useNavigate();
  const { aba } = Route.useSearch();
  const irPara = (a: string) => navigate({ to: "/financeiro", search: { aba: a } });

  const {
    data: D,
    mutate,
    error,
  } = useSWR<DadosFluxo>(`/financeiro/fluxo/dados?ano=${ANO_REF}`, apiFetch);

  const [mesRef, setMesRef] = useState(() => new Date().getMonth() + 1);
  const [conta, setConta] = useState("TODAS");
  const [q, setQ] = useState("");
  const [filtroCat, setFiltroCat] = useState("TODAS");
  const [filtroTipo, setFiltroTipo] = useState("TODOS");
  const [limit, setLimit] = useState(50);
  const [novoAberto, setNovoAberto] = useState(false);
  const [novo, setNovo] = useState({
    tipo: "saida",
    forn: "",
    valor: "",
    data: new Date().toISOString().slice(0, 10),
    cat: "",
    obs: "",
  });
  const [compra, setCompra] = useState({ grupo: "CAPAL", valor: "", obs: "" });
  const [alertaCompra, setAlertaCompra] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const arquivoImportRef = useRef<HTMLInputElement>(null);

  const MESES = D?.meses ?? [
    "JAN",
    "FEV",
    "MAR",
    "ABR",
    "MAI",
    "JUN",
    "JUL",
    "AGO",
    "SET",
    "OUT",
    "NOV",
    "DEZ",
  ];
  const periodoLabel = `${MESES[mesRef - 1]}/${D?.ano ?? ANO_REF}`;

  // ---------- cálculos (mesma lógica do design) ----------

  const calc = useMemo(() => {
    const extrato = (D?.extrato ?? []).map((r) => ({ ...r, v: Number(r.valor) }));
    const doMes = extrato.filter((r) => Number(r.data.slice(5, 7)) === mesRef);
    const entradas = doMes.filter((r) => r.tipo === "entrada").reduce((a, b) => a + b.v, 0);
    const saidas = doMes.filter((r) => r.tipo === "saida").reduce((a, b) => a + b.v, 0);

    const financMesArr = new Array(12).fill(0);
    (D?.financiamentos ?? []).forEach((f) => {
      if (f.mes_primeira_parcela)
        financMesArr[f.mes_primeira_parcela - 1] += f.parcelas?.[String(ANO_REF)] ?? 0;
    });

    const previsao = D?.previsao ?? [];
    const previstoPorMes = MESES.map(
      (_, mi) => previsao.reduce((a, g) => a + (g.meses[mi] || 0), 0) + financMesArr[mi],
    );

    const realizadoPorMes = new Array(12).fill(0);
    extrato
      .filter((r) => r.tipo === "saida")
      .forEach((r) => {
        realizadoPorMes[Number(r.data.slice(5, 7)) - 1] += r.v;
      });

    const porCat: Record<string, number> = {};
    doMes
      .filter((r) => r.tipo === "saida")
      .forEach((r) => {
        const c = r.categoria || "SEM CATEGORIA";
        porCat[c] = (porCat[c] || 0) + r.v;
      });

    const realizadoAnoCat: Record<string, number> = {};
    extrato
      .filter((r) => r.tipo === "saida")
      .forEach((r) => {
        const c = r.categoria || "SEM CATEGORIA";
        realizadoAnoCat[c] = (realizadoAnoCat[c] || 0) + r.v;
      });

    const comprasPorGrupo: Record<string, number> = {};
    (D?.compras ?? []).forEach((cp) => {
      comprasPorGrupo[cp.grupo] = (comprasPorGrupo[cp.grupo] || 0) + Number(cp.valor);
    });

    return {
      extrato,
      doMes,
      entradas,
      saidas,
      financMesArr,
      previstoPorMes,
      realizadoPorMes,
      porCat,
      realizadoAnoCat,
      comprasPorGrupo,
    };
  }, [D, mesRef, MESES]);

  // ---------- mutações ----------

  async function classificar(id: string, categoria: string) {
    try {
      await apiFetch(`/financeiro/fluxo/extrato/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ categoria: categoria || null }),
      });
      mutate();
      toast.success(categoria ? `Categoria atualizada para ${categoria}` : "Categoria removida");
    } catch (e) {
      toast.error(`Falha ao classificar: ${(e as Error).message}`);
    }
  }

  async function editarCelula(grupo: string, mes: number, valorTxt: string) {
    const valor = parseValorBr(valorTxt);
    try {
      await apiFetch(`/financeiro/fluxo/previsao`, {
        method: "PATCH",
        body: JSON.stringify({ ano: ANO_REF, grupo, mes, valor }),
      });
      mutate();
      toast.success("Previsão do mês atualizada");
    } catch (e) {
      toast.error(`Falha ao salvar previsão: ${(e as Error).message}`);
    }
  }

  async function salvarNovo() {
    const valor = parseValorBr(novo.valor);
    if (!novo.forn || !valor) {
      toast.error("Informe fornecedor e valor");
      return;
    }
    setSalvando(true);
    try {
      await apiFetch(`/financeiro/fluxo/extrato`, {
        method: "POST",
        body: JSON.stringify({
          data: novo.data,
          fornecedor: novo.forn,
          valor,
          tipo: novo.tipo,
          categoria: novo.cat || null,
          observacao: novo.obs || null,
        }),
      });
      await mutate();
      setNovoAberto(false);
      setMesRef(Number(novo.data.slice(5, 7)));
      setNovo({ tipo: "saida", forn: "", valor: "", data: novo.data, cat: "", obs: "" });
      irPara("extrato");
      toast.success(`Lançamento de R$ ${fmt(valor)} registrado`);
    } catch (e) {
      toast.error(`Falha ao salvar: ${(e as Error).message}`);
    } finally {
      setSalvando(false);
    }
  }

  async function lancarCompra() {
    const valor = parseValorBr(compra.valor);
    if (!valor) {
      setAlertaCompra("Informe o valor da compra.");
      return;
    }
    try {
      const r = await apiFetch<{ estouro: boolean; disponivel_antes: number }>(
        `/financeiro/fluxo/compras`,
        {
          method: "POST",
          body: JSON.stringify({ grupo: compra.grupo, valor, justificativa: compra.obs || null }),
        },
      );
      await mutate();
      setCompra({ ...compra, valor: "", obs: "" });
      if (r.estouro) {
        setAlertaCompra(
          `Compra registrada com estouro — financeiro notificado. Justificativa: ${compra.obs}`,
        );
        toast.warning("Notificação de estouro enviada ao financeiro");
      } else {
        setAlertaCompra(null);
        toast.success(`Compra de R$ ${fmt(valor)} lançada em ${compra.grupo}`);
      }
    } catch (e) {
      setAlertaCompra((e as Error).message);
    }
  }

  async function importarArquivo(file: File) {
    const form = new FormData();
    form.append("file", file);
    toast.info(`Importando ${file.name}…`);
    try {
      const corpo = await apiUpload<{
        importadas: number;
        classificadas_automaticamente: number;
        sem_categoria: number;
      }>("/financeiro/fluxo/importar", form);
      await mutate();
      toast.success(
        `${corpo.importadas} linhas importadas (${corpo.classificadas_automaticamente} classificadas automaticamente, ${corpo.sem_categoria} a revisar)`,
      );
    } catch (e) {
      toast.error(`Importação falhou: ${(e as Error).message}`);
    }
  }

  // ---------- estados de carregamento ----------

  if (error) {
    return (
      <div style={{ padding: 40, textAlign: "center", color: C.cinzaEscuro, lineHeight: 1.9 }}>
        <b>Não foi possível carregar os dados do Financeiro.</b>
        <br />
        <span style={{ fontSize: 12, color: C.cinza }}>{String((error as Error).message)}</span>
        <br />
        <span
          style={{
            fontSize: 12.5,
            color: C.cinza,
            display: "inline-block",
            marginTop: 10,
            maxWidth: 520,
          }}
        >
          Verifique a conexão com o Supabase (variáveis{" "}
          <code style={{ background: "#F0ECE5", padding: "1px 6px", borderRadius: 5 }}>
            SUPABASE_URL
          </code>{" "}
          e chave de acesso) e tente novamente.
        </span>
        <br />
        <button
          onClick={() => mutate()}
          style={{
            marginTop: 14,
            height: 36,
            padding: "0 16px",
            border: `1px solid ${C.verde}`,
            borderRadius: 9,
            background: "#fff",
            color: C.verde,
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            cursor: "pointer",
          }}
        >
          Tentar novamente
        </button>
      </div>
    );
  }
  if (!D) {
    return (
      <div style={{ padding: 40, textAlign: "center", color: C.cinza }}>
        Carregando dados do financeiro…
      </div>
    );
  }

  const {
    doMes,
    entradas,
    saidas,
    financMesArr,
    previstoPorMes,
    realizadoPorMes,
    porCat,
    realizadoAnoCat,
    comprasPorGrupo,
  } = calc;
  const semCategoria = calc.extrato.filter((r) => !r.categoria).length;

  // ---------- derivações por aba ----------

  const previstoMes = previstoPorMes[mesRef - 1];
  const kpis = [
    {
      label: `Entradas ${periodoLabel}`,
      valor: `R$ ${fmt(entradas)}`,
      sub: `${doMes.filter((r) => r.tipo === "entrada").length} créditos conciliados`,
      cor: C.verde,
      corValor: C.tinta,
    },
    {
      label: `Saídas ${periodoLabel}`,
      valor: `R$ ${fmt(saidas)}`,
      sub: `${doMes.filter((r) => r.tipo === "saida").length} débitos conciliados`,
      cor: C.vermelho,
      corValor: C.tinta,
    },
    {
      label: "Resultado do mês",
      valor: `R$ ${fmt(entradas - saidas)}`,
      sub: entradas - saidas < 0 ? "Consumo de caixa no período" : "Geração de caixa no período",
      cor: C.ambar,
      corValor: entradas - saidas < 0 ? C.vermelho : C.verde,
    },
    {
      label: "Previsto a pagar",
      valor: `R$ ${fmt(previstoMes)}`,
      sub: "Contas fixas + financiamentos do mês",
      cor: C.azul,
      corValor: C.tinta,
    },
  ];

  const maxBar = Math.max(1, ...previstoPorMes, ...realizadoPorMes);

  const catList = Object.entries(porCat)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 9);
  const maxCat = Math.max(1, ...catList.map((c) => c[1]));
  const paleta = [
    C.verde,
    "#4A8A5C",
    C.ambar,
    C.azul,
    C.vermelho,
    "#6F8F5F",
    "#8A7A5A",
    "#7A6E66",
    "#A0968C",
  ];

  const grupoRows = (D.previsao ?? []).map((g) => {
    const orcado = g.meses[mesRef - 1] || 0;
    const cats = MAP_GRUPO[g.grupo] ?? [];
    const realizado = doMes
      .filter((r) => r.tipo === "saida" && r.categoria && cats.includes(r.categoria))
      .reduce((a, b) => a + b.v, 0);
    const saldo = orcado - realizado;
    return {
      grupo: g.grupo,
      tipo: g.natureza ?? "",
      orcado,
      realizado,
      saldo,
      pct: Math.min(100, orcado ? (realizado / orcado) * 100 : 0),
    };
  });

  const filtrados = calc.extrato.filter((r) => {
    if (Number(r.data.slice(5, 7)) !== mesRef) return false;
    if (filtroCat === "SEM" && r.categoria) return false;
    if (filtroCat !== "TODAS" && filtroCat !== "SEM" && r.categoria !== filtroCat) return false;
    if (filtroTipo !== "TODOS" && r.tipo !== filtroTipo) return false;
    const alvo = `${r.fornecedor ?? ""} ${r.historico ?? ""} ${r.observacao ?? ""}`.toLowerCase();
    if (q.trim() && !alvo.includes(q.trim().toLowerCase())) return false;
    return true;
  });
  const somaEnt = filtrados.filter((r) => r.tipo === "entrada").reduce((a, b) => a + b.v, 0);
  const somaSai = filtrados.filter((r) => r.tipo === "saida").reduce((a, b) => a + b.v, 0);

  const totaisMes = MESES.map(
    (_, mi) => (D.previsao ?? []).reduce((a, g) => a + (g.meses[mi] || 0), 0) + financMesArr[mi],
  );
  const totalAnoPagar = (D.previsao ?? []).reduce(
    (a, g) => a + g.meses.reduce((x, y) => x + y, 0),
    0,
  );

  const anos = Array.from({ length: 9 }, (_, i) => ANO_REF + i);
  const compromissoAno = (D.financiamentos ?? []).reduce(
    (s, f) => s + (f.parcelas?.[String(ANO_REF)] ?? 0),
    0,
  );
  const pagoFinanc = calc.extrato
    .filter((r) => r.tipo === "saida" && r.categoria === "PARCELAS BANCO")
    .reduce((a, b) => a + b.v, 0);

  const entradasMes = doMes.filter((r) => r.tipo === "entrada");
  const maiorEntrada = entradasMes.slice().sort((a, b) => b.v - a.v)[0];

  const orcamentoRows = (D.previsao ?? []).map((g) => {
    const orcado = g.meses.reduce((a, b) => a + b, 0);
    const cats = MAP_GRUPO[g.grupo] ?? [];
    const usado =
      cats.reduce((a, c) => a + (realizadoAnoCat[c] || 0), 0) + (comprasPorGrupo[g.grupo] || 0);
    const pct = orcado ? (usado / orcado) * 100 : 0;
    const cor = pct > 100 ? C.vermelho : pct > 80 ? C.ambar : C.verde;
    return {
      grupo: g.grupo,
      orcado,
      usado,
      saldo: orcado - usado,
      pct,
      cor,
      bg: pct > 100 ? "#FDF3F3" : "#fff",
    };
  });

  const boletosSemNota = doMes.filter(
    (r) => r.tipo === "saida" && /boleto/i.test(r.historico ?? ""),
  );

  const filtros = [
    {
      k: "mes",
      label: "Mês",
      value: String(mesRef),
      opcoes: MESES.map((m, i) => ({ v: String(i + 1), label: `${m} / ${D?.ano ?? ANO_REF}` })),
      onChange: (v: string) => {
        setMesRef(Number(v));
        setLimit(50);
      },
    },
    {
      k: "conta",
      label: "Conta bancária",
      value: conta,
      opcoes: [
        { v: "TODAS", label: "Todas as contas" },
        ...(D.contas_bancarias ?? []).map((c) => ({ v: c.id, label: c.nome })),
      ],
      onChange: setConta,
    },
  ];

  const inputStyle: React.CSSProperties = {
    height: 38,
    padding: "0 11px",
    border: `1px solid ${C.borda}`,
    borderRadius: 9,
    background: C.campo,
    fontSize: 12.5,
    color: C.tinta,
  };

  // ---------- render ----------

  return (
    <div
      className="tela-cheia"
      style={{
        padding: "0 0 48px",
        background: C.fundo,
        minHeight: "100%",
        color: C.tinta,
      }}
    >
      {/* cabeçalho da tela */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 20,
          flexWrap: "wrap",
          padding: "16px clamp(14px, 3vw, 28px)",
          background: "#fff",
          borderBottom: `1px solid ${C.borda}`,
        }}
      >
        <div>
          <div
            style={{
              fontSize: 9,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "#9A928A",
            }}
          >
            Financeiro · {(ABAS.find((t) => t[0] === aba) ?? ABAS[0]!)[1]}
          </div>
          <h1 style={{ margin: 0, fontSize: 21, fontWeight: 700, letterSpacing: "-0.01em" }}>
            {TITULOS[aba] ?? TITULOS["geral"]}
          </h1>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button
            onClick={() => setNovoAberto(true)}
            style={{
              height: 38,
              padding: "0 15px",
              border: "1px solid #CFC8BE",
              borderRadius: 10,
              background: "#fff",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.09em",
              textTransform: "uppercase",
              color: C.verde,
              cursor: "pointer",
            }}
          >
            + Lançamento
          </button>
          <button
            onClick={() => irPara("import")}
            style={{
              height: 38,
              padding: "0 16px",
              border: "none",
              borderRadius: 10,
              background: C.verde,
              color: "#fff",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.09em",
              textTransform: "uppercase",
              cursor: "pointer",
            }}
          >
            Importar arquivo
          </button>
        </div>
      </header>

      {/* abas */}
      <div
        style={{
          display: "flex",
          gap: 4,
          padding: "0 clamp(10px, 3vw, 28px)",
          background: "#fff",
          borderBottom: `1px solid ${C.borda}`,
          overflowX: "auto",
        }}
      >
        {ABAS.map(([id, label]) => (
          <button
            key={id}
            onClick={() => irPara(id)}
            style={{
              padding: "11px 12px",
              border: "none",
              background: "transparent",
              cursor: "pointer",
              fontSize: 12.5,
              whiteSpace: "nowrap",
              color: aba === id ? C.verde : C.cinza,
              fontWeight: aba === id ? 700 : 500,
              boxShadow: aba === id ? `inset 0 -2px 0 ${C.verde}` : "none",
            }}
          >
            {label}
          </button>
        ))}
        <span
          style={{
            marginLeft: "auto",
            alignSelf: "center",
            padding: "0 4px",
            fontSize: 11,
            color: C.cinza,
            whiteSpace: "nowrap",
          }}
        >
          Sem categoria: <b style={{ color: C.ambarClaro, fontFamily: mono }}>{semCategoria}</b>
        </span>
      </div>

      <div
        style={{
          padding: "18px clamp(14px, 3vw, 28px) 0",
          display: "flex",
          flexDirection: "column",
          gap: 20,
        }}
      >
        {/* filtros */}
        <div
          style={{
            ...cardStyle,
            padding: "14px 18px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-end",
            gap: 14,
            overflow: "visible",
          }}
        >
          {filtros.map((f) => (
            <label
              key={f.k}
              style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 170 }}
            >
              <span
                style={{
                  fontSize: 9,
                  letterSpacing: "0.16em",
                  textTransform: "uppercase",
                  color: C.cinza,
                  fontWeight: 700,
                }}
              >
                {f.label}
              </span>
              <select
                value={f.value}
                onChange={(e) => f.onChange(e.target.value)}
                style={{ ...inputStyle, cursor: "pointer" }}
              >
                {f.opcoes.map((o) => (
                  <option key={o.v} value={o.v}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>

        {/* ============ VISÃO GERAL ============ */}
        {aba === "geral" && (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(250px,1fr))",
                gap: 14,
              }}
            >
              {kpis.map((k) => (
                <div
                  key={k.label}
                  style={{
                    ...cardStyle,
                    padding: "16px 18px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 9,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 3, background: k.cor }} />
                    <span
                      style={{
                        fontSize: 9,
                        letterSpacing: "0.16em",
                        textTransform: "uppercase",
                        color: C.cinza,
                        fontWeight: 600,
                      }}
                    >
                      {k.label}
                    </span>
                  </div>
                  <div
                    style={{
                      fontFamily: mono,
                      fontSize: 23,
                      fontWeight: 600,
                      letterSpacing: "-0.03em",
                      whiteSpace: "nowrap",
                      color: k.corValor,
                    }}
                  >
                    {k.valor}
                  </div>
                  <div style={{ fontSize: 11, color: C.cinza }}>{k.sub}</div>
                </div>
              ))}
            </div>

            <div
              className="grid-resp-2"
              style={{ "--colunas": "minmax(0,1.55fr) minmax(0,1fr)" } as React.CSSProperties}
            >
              <div style={{ ...cardStyle, padding: "18px 20px 14px" }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    marginBottom: 18,
                  }}
                >
                  <div>
                    <h2 style={h2Style}>Previsto × realizado {D?.ano ?? ANO_REF}</h2>
                    <p style={subStyle}>
                      Contas a pagar + financiamentos contra o extrato conciliado
                    </p>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: 14,
                      fontSize: 10,
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      color: "#6F6660",
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span
                        style={{ width: 10, height: 10, borderRadius: 3, background: C.verdeSuave }}
                      />
                      Previsto
                    </span>
                    <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span
                        style={{ width: 10, height: 10, borderRadius: 3, background: C.verde }}
                      />
                      Realizado
                    </span>
                  </div>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(12, minmax(0,1fr))",
                    gap: 8,
                    alignItems: "end",
                    height: 200,
                  }}
                >
                  {MESES.map((m, mi) => (
                    <div
                      key={m}
                      title={`${m} · previsto R$ ${compact(previstoPorMes[mi])} · realizado R$ ${compact(realizadoPorMes[mi])}`}
                      style={{ display: "flex", alignItems: "flex-end", gap: 3, height: "100%" }}
                    >
                      <div
                        style={{
                          flex: 1,
                          background: C.verdeSuave,
                          borderRadius: "4px 4px 0 0",
                          height: `${Math.max(2, (previstoPorMes[mi] / maxBar) * 100)}%`,
                        }}
                      />
                      <div
                        style={{
                          flex: 1,
                          background: C.verde,
                          borderRadius: "4px 4px 0 0",
                          height: `${Math.max(2, (realizadoPorMes[mi] / maxBar) * 100)}%`,
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(12, minmax(0,1fr))",
                    gap: 8,
                    marginTop: 8,
                    borderTop: `1px solid ${C.bordaSuave}`,
                    paddingTop: 8,
                  }}
                >
                  {MESES.map((m, mi) => (
                    <div
                      key={m}
                      style={{
                        textAlign: "center",
                        fontSize: 9,
                        letterSpacing: "0.08em",
                        color: mi === mesRef - 1 ? C.verde : "#9A928A",
                        fontWeight: 600,
                      }}
                    >
                      {m}
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ ...cardStyle, padding: "18px 20px" }}>
                <h2 style={h2Style}>Saídas por categoria</h2>
                <p style={{ ...subStyle, marginBottom: 16 }}>
                  {periodoLabel} · R$ {fmt(saidas)}
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
                  {catList.map(([nome, valor], i) => (
                    <div key={nome} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "baseline",
                          gap: 10,
                        }}
                      >
                        <span style={{ fontSize: 11.5, fontWeight: 500, color: "#3A342F" }}>
                          {nome}
                        </span>
                        <span style={{ fontFamily: mono, fontSize: 11.5, color: C.cinzaEscuro }}>
                          R$ {fmt(valor)}
                        </span>
                      </div>
                      <div
                        style={{
                          height: 6,
                          background: "#F0ECE5",
                          borderRadius: 99,
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: `${((valor / maxCat) * 100).toFixed(1)}%`,
                            background: paleta[i % paleta.length],
                            borderRadius: 99,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                  {catList.length === 0 && (
                    <div style={{ color: C.cinza, fontSize: 12 }}>Sem saídas no período.</div>
                  )}
                </div>
              </div>
            </div>

            <div style={cardStyle}>
              <div
                style={{
                  padding: "16px 20px",
                  borderBottom: `1px solid ${C.bordaSuave}`,
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                }}
              >
                <h2 style={{ ...h2Style, margin: 0 }}>
                  Orçado × realizado por grupo — {periodoLabel}
                </h2>
                <span style={{ fontSize: 11, color: C.cinza }}>
                  Base: planilha CONTAS {D?.ano ?? ANO_REF}
                </span>
              </div>
              <div className="rolagem-x" style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: C.campo }}>
                      <th style={{ ...th, padding: "10px 20px" }}>Grupo</th>
                      <th style={th}>Natureza</th>
                      <th style={{ ...th, textAlign: "right" }}>Orçado</th>
                      <th style={{ ...th, textAlign: "right" }}>Realizado</th>
                      <th style={{ ...th, textAlign: "right", padding: "10px 20px" }}>Saldo</th>
                      <th style={{ width: 180 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {grupoRows.map((g) => (
                      <tr key={g.grupo} style={{ borderTop: "1px solid #F1EDE6" }}>
                        <td style={{ padding: "11px 20px", fontWeight: 600 }}>{g.grupo}</td>
                        <td style={{ padding: "11px 12px", color: "#78716C" }}>{g.tipo}</td>
                        <td style={{ padding: "11px 12px", textAlign: "right", fontFamily: mono }}>
                          {fmt(g.orcado)}
                        </td>
                        <td style={{ padding: "11px 12px", textAlign: "right", fontFamily: mono }}>
                          {fmt(g.realizado)}
                        </td>
                        <td
                          style={{
                            padding: "11px 20px",
                            textAlign: "right",
                            fontFamily: mono,
                            fontWeight: 600,
                            color: g.saldo < 0 ? C.vermelho : C.verde,
                          }}
                        >
                          {fmt(g.saldo)}
                        </td>
                        <td style={{ padding: "11px 20px 11px 0" }}>
                          <div
                            style={{
                              height: 6,
                              background: "#F0ECE5",
                              borderRadius: 99,
                              overflow: "hidden",
                            }}
                          >
                            <div
                              style={{
                                height: "100%",
                                width: `${g.pct.toFixed(1)}%`,
                                background: g.saldo < 0 ? C.vermelho : C.verde,
                                borderRadius: 99,
                              }}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ============ EXTRATO ============ */}
        {aba === "extrato" && (
          <div style={cardStyle}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "14px 18px",
                borderBottom: `1px solid ${C.bordaSuave}`,
                flexWrap: "wrap",
              }}
            >
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setLimit(50);
                }}
                placeholder="Buscar fornecedor, histórico ou observação"
                style={{ ...inputStyle, flex: 1, minWidth: 240, height: 36, fontSize: 13 }}
              />
              <select
                value={filtroCat}
                onChange={(e) => {
                  setFiltroCat(e.target.value);
                  setLimit(50);
                }}
                style={{ ...inputStyle, height: 36, cursor: "pointer" }}
              >
                <option value="TODAS">Todas as categorias</option>
                <option value="SEM">⚠ Sem categoria</option>
                {D.categorias.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <div
                style={{
                  display: "flex",
                  border: `1px solid ${C.borda}`,
                  borderRadius: 9,
                  overflow: "hidden",
                }}
              >
                {(
                  [
                    ["TODOS", "Tudo"],
                    ["entrada", "Entradas"],
                    ["saida", "Saídas"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => {
                      setFiltroTipo(id);
                      setLimit(50);
                    }}
                    style={{
                      height: 36,
                      padding: "0 13px",
                      border: "none",
                      borderRight: `1px solid ${C.borda}`,
                      background: filtroTipo === id ? C.verde : C.campo,
                      color: filtroTipo === id ? "#fff" : C.cinzaEscuro,
                      fontSize: 11,
                      fontWeight: 700,
                      letterSpacing: "0.07em",
                      textTransform: "uppercase",
                      cursor: "pointer",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span style={{ fontSize: 11, color: C.cinza, fontFamily: mono }}>
                {filtrados.length} de {doMes.length} linhas
              </span>
            </div>
            <div style={{ maxHeight: 620, overflow: "auto" }}>
              <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: C.campo, position: "sticky", top: 0, zIndex: 2 }}>
                    <th
                      style={{ ...th, padding: "10px 18px", borderBottom: `1px solid ${C.borda}` }}
                    >
                      Data
                    </th>
                    <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>Histórico</th>
                    <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>
                      Fornecedor / favorecido
                    </th>
                    <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>Categoria</th>
                    <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>Observação</th>
                    <th
                      style={{
                        ...th,
                        textAlign: "right",
                        padding: "10px 18px",
                        borderBottom: `1px solid ${C.borda}`,
                      }}
                    >
                      Valor
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.slice(0, limit).map((r) => (
                    <tr
                      key={r.id}
                      style={{
                        borderTop: "1px solid #F4F1EB",
                        background: r.categoria ? "#fff" : "#FDF7EC",
                      }}
                    >
                      <td
                        style={{
                          padding: "9px 18px",
                          fontFamily: mono,
                          color: C.cinzaEscuro,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {dataBr(r.data)}
                      </td>
                      <td style={{ padding: "9px 10px", color: "#78716C", whiteSpace: "nowrap" }}>
                        {r.historico}
                      </td>
                      <td style={{ padding: "9px 10px", fontWeight: 500 }}>
                        {r.fornecedor || "—"}
                      </td>
                      <td style={{ padding: "9px 10px" }}>
                        <select
                          value={r.categoria ?? ""}
                          onChange={(e) => classificar(r.id, e.target.value)}
                          style={{
                            height: 30,
                            maxWidth: 210,
                            padding: "0 8px",
                            border: `1px solid ${r.categoria ? C.borda : C.ambarClaro}`,
                            borderRadius: 8,
                            background: r.categoria ? C.campo : "#FCEFD6",
                            fontSize: 11.5,
                            color: "#3A342F",
                            cursor: "pointer",
                          }}
                        >
                          <option value="">— sem categoria —</option>
                          {D.categorias.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={{ padding: "9px 10px", color: C.cinza, fontSize: 11.5 }}>
                        {r.observacao || "—"}
                      </td>
                      <td
                        style={{
                          padding: "9px 18px",
                          textAlign: "right",
                          fontFamily: mono,
                          fontWeight: 600,
                          whiteSpace: "nowrap",
                          color: r.tipo === "entrada" ? C.verde : C.vermelho,
                        }}
                      >
                        {r.tipo === "entrada" ? "+ " : "− "}
                        {fmt(r.v)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div
              style={{
                padding: "14px 18px",
                borderTop: `1px solid ${C.bordaSuave}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                background: C.campo,
                flexWrap: "wrap",
              }}
            >
              <button
                onClick={() => setLimit(limit + 50)}
                style={{
                  height: 34,
                  padding: "0 14px",
                  border: "1px solid #CFC8BE",
                  borderRadius: 9,
                  background: "#fff",
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "#3A342F",
                  cursor: "pointer",
                }}
              >
                Carregar mais 50
              </button>
              <div style={{ display: "flex", gap: 22, fontFamily: mono, fontSize: 12.5 }}>
                <span style={{ color: C.verde }}>Entradas R$ {fmt(somaEnt)}</span>
                <span style={{ color: C.vermelho }}>Saídas R$ {fmt(somaSai)}</span>
                <span style={{ fontWeight: 600 }}>Saldo R$ {fmt(somaEnt - somaSai)}</span>
              </div>
            </div>
          </div>
        )}

        {/* ============ CONTAS A PAGAR ============ */}
        {aba === "pagar" && (
          <>
            <div style={cardStyle}>
              <div
                style={{
                  padding: "16px 20px",
                  borderBottom: `1px solid ${C.bordaSuave}`,
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  gap: 16,
                }}
              >
                <div>
                  <h2 style={h2Style}>Contas a pagar e gastos fixos · {D?.ano ?? ANO_REF}</h2>
                  <p style={subStyle}>
                    Edite uma célula e pressione Enter para salvar o valor previsto do mês
                  </p>
                </div>
                <span
                  style={{ fontFamily: mono, fontSize: 13, fontWeight: 600, whiteSpace: "nowrap" }}
                >
                  Total ano R$ {fmt(totalAnoPagar)}
                </span>
              </div>
              <div style={{ overflow: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    fontSize: 12,
                    minWidth: 1180,
                    borderCollapse: "collapse",
                  }}
                >
                  <thead>
                    <tr style={{ background: C.campo }}>
                      <th
                        style={{
                          ...th,
                          padding: "10px 18px",
                          position: "sticky",
                          left: 0,
                          background: C.campo,
                          borderBottom: `1px solid ${C.borda}`,
                        }}
                      >
                        Grupo
                      </th>
                      {MESES.map((m) => (
                        <th
                          key={m}
                          style={{
                            ...th,
                            textAlign: "right",
                            padding: "10px 8px",
                            borderBottom: `1px solid ${C.borda}`,
                          }}
                        >
                          {m}
                        </th>
                      ))}
                      <th
                        style={{
                          ...th,
                          textAlign: "right",
                          padding: "10px 18px",
                          color: C.verde,
                          fontWeight: 700,
                          borderBottom: `1px solid ${C.borda}`,
                        }}
                      >
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(D.previsao ?? []).map((g) => (
                      <tr key={g.grupo} style={{ borderTop: "1px solid #F4F1EB" }}>
                        <td
                          style={{
                            padding: "9px 18px",
                            fontWeight: 600,
                            position: "sticky",
                            left: 0,
                            background: "#fff",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {g.grupo}
                        </td>
                        {g.meses.map((v, mi) => (
                          <td key={mi} style={{ padding: "4px 4px", textAlign: "right" }}>
                            <input
                              defaultValue={v ? fmt(v) : ""}
                              onBlur={(e) => {
                                if (parseValorBr(e.target.value) !== v)
                                  editarCelula(g.grupo, mi + 1, e.target.value);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                              }}
                              style={{
                                width: "100%",
                                minWidth: 78,
                                height: 30,
                                textAlign: "right",
                                padding: "0 7px",
                                border: "1px solid transparent",
                                borderRadius: 7,
                                background: mi === mesRef - 1 ? "#F3F6F3" : "transparent",
                                fontFamily: mono,
                                fontSize: 11.5,
                                color: v ? C.tinta : "#C6BFB4",
                              }}
                            />
                          </td>
                        ))}
                        <td
                          style={{
                            padding: "9px 18px",
                            textAlign: "right",
                            fontFamily: mono,
                            fontWeight: 600,
                          }}
                        >
                          {fmt(g.meses.reduce((a, b) => a + b, 0))}
                        </td>
                      </tr>
                    ))}
                    <tr style={{ borderTop: `2px solid ${C.borda}`, background: C.campo }}>
                      <td
                        style={{
                          padding: "11px 18px",
                          fontSize: 9,
                          letterSpacing: "0.14em",
                          textTransform: "uppercase",
                          fontWeight: 700,
                          position: "sticky",
                          left: 0,
                          background: C.campo,
                        }}
                      >
                        Financiamentos
                      </td>
                      {financMesArr.map((f, i) => (
                        <td
                          key={i}
                          style={{
                            padding: "11px 8px",
                            textAlign: "right",
                            fontFamily: mono,
                            color: C.azul,
                          }}
                        >
                          {f ? fmt(f) : "—"}
                        </td>
                      ))}
                      <td
                        style={{
                          padding: "11px 18px",
                          textAlign: "right",
                          fontFamily: mono,
                          fontWeight: 600,
                          color: C.azul,
                        }}
                      >
                        {fmt(financMesArr.reduce((a, b) => a + b, 0))}
                      </td>
                    </tr>
                    <tr style={{ borderTop: `1px solid ${C.borda}`, background: "#F3F6F3" }}>
                      <td
                        style={{
                          padding: "12px 18px",
                          fontSize: 9,
                          letterSpacing: "0.14em",
                          textTransform: "uppercase",
                          fontWeight: 700,
                          position: "sticky",
                          left: 0,
                          background: "#F3F6F3",
                        }}
                      >
                        Total mês
                      </td>
                      {totaisMes.map((t, i) => (
                        <td
                          key={i}
                          style={{
                            padding: "12px 8px",
                            textAlign: "right",
                            fontFamily: mono,
                            fontWeight: 600,
                          }}
                        >
                          {compact(t)}
                        </td>
                      ))}
                      <td
                        style={{
                          padding: "12px 18px",
                          textAlign: "right",
                          fontFamily: mono,
                          fontWeight: 700,
                          color: C.verde,
                        }}
                      >
                        {compact(totaisMes.reduce((a, b) => a + b, 0))}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div style={cardStyle}>
              <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.bordaSuave}` }}>
                <h2 style={h2Style}>CAPAL — detalhamento por matrícula</h2>
                <p style={subStyle}>Janeiro e fevereiro somados em todas as matrículas</p>
              </div>
              <div style={{ overflow: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    fontSize: 12,
                    minWidth: 1180,
                    borderCollapse: "collapse",
                  }}
                >
                  <thead>
                    <tr style={{ background: C.campo }}>
                      <th
                        style={{
                          ...th,
                          padding: "10px 18px",
                          borderBottom: `1px solid ${C.borda}`,
                        }}
                      >
                        Matrícula
                      </th>
                      {MESES.map((m) => (
                        <th
                          key={m}
                          style={{
                            ...th,
                            textAlign: "right",
                            padding: "10px 8px",
                            borderBottom: `1px solid ${C.borda}`,
                          }}
                        >
                          {m}
                        </th>
                      ))}
                      <th
                        style={{
                          ...th,
                          textAlign: "right",
                          padding: "10px 18px",
                          color: C.verde,
                          fontWeight: 700,
                          borderBottom: `1px solid ${C.borda}`,
                        }}
                      >
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(D.capal ?? []).map((row) => (
                      <tr key={row.matricula} style={{ borderTop: "1px solid #F4F1EB" }}>
                        <td style={{ padding: "9px 18px", fontWeight: 600, whiteSpace: "nowrap" }}>
                          {row.matricula}
                        </td>
                        {row.meses.map((v, i) => (
                          <td
                            key={i}
                            style={{
                              padding: "9px 8px",
                              textAlign: "right",
                              fontFamily: mono,
                              color: v ? C.tinta : "#C6BFB4",
                            }}
                          >
                            {v ? fmt(v) : "—"}
                          </td>
                        ))}
                        <td
                          style={{
                            padding: "9px 18px",
                            textAlign: "right",
                            fontFamily: mono,
                            fontWeight: 600,
                          }}
                        >
                          {fmt(row.meses.reduce((a, b) => a + b, 0))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ============ CONTAS A RECEBER ============ */}
        {aba === "receber" && (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(250px,1fr))",
                gap: 14,
              }}
            >
              {[
                {
                  label: `Recebido ${periodoLabel}`,
                  valor: `R$ ${fmt(entradas)}`,
                  sub: `${entradasMes.length} créditos no extrato`,
                  cor: C.verde,
                },
                {
                  label: "Programado a receber",
                  valor: `R$ ${fmt(calc.extrato.filter((r) => r.origem === "programado").reduce((a, b) => a + b.v, 0))}`,
                  sub: "Recebimentos futuros cadastrados",
                  cor: C.ambar,
                },
                {
                  label: "Maior recebimento",
                  valor: `R$ ${fmt(maiorEntrada?.v ?? 0)}`,
                  sub: maiorEntrada?.fornecedor ?? "—",
                  cor: C.azul,
                },
              ].map((k) => (
                <div
                  key={k.label}
                  style={{
                    ...cardStyle,
                    padding: "16px 18px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 9,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 3, background: k.cor }} />
                    <span
                      style={{
                        fontSize: 9,
                        letterSpacing: "0.16em",
                        textTransform: "uppercase",
                        color: C.cinza,
                        fontWeight: 600,
                      }}
                    >
                      {k.label}
                    </span>
                  </div>
                  <div
                    style={{
                      fontFamily: mono,
                      fontSize: 23,
                      fontWeight: 600,
                      letterSpacing: "-0.03em",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {k.valor}
                  </div>
                  <div style={{ fontSize: 11, color: C.cinza }}>{k.sub}</div>
                </div>
              ))}
            </div>
            <div style={cardStyle}>
              <div
                style={{
                  padding: "16px 20px",
                  borderBottom: `1px solid ${C.bordaSuave}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                }}
              >
                <div>
                  <h2 style={h2Style}>Contas a receber — {periodoLabel}</h2>
                  <p style={subStyle}>Créditos conciliados no extrato e recebimentos programados</p>
                </div>
                <button
                  onClick={() => {
                    setNovo({ ...novo, tipo: "entrada" });
                    setNovoAberto(true);
                  }}
                  style={{
                    height: 34,
                    padding: "0 14px",
                    border: `1px solid ${C.verde}`,
                    borderRadius: 9,
                    background: "#fff",
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: C.verde,
                    cursor: "pointer",
                  }}
                >
                  + Conta a receber
                </button>
              </div>
              <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: C.campo }}>
                    <th style={{ ...th, padding: "10px 20px" }}>Data</th>
                    <th style={th}>Pagador</th>
                    <th style={th}>Categoria</th>
                    <th style={th}>Observação</th>
                    <th style={{ ...th, textAlign: "center" }}>Status</th>
                    <th style={{ ...th, textAlign: "right", padding: "10px 20px" }}>Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {entradasMes.map((r) => (
                    <tr key={r.id} style={{ borderTop: "1px solid #F4F1EB" }}>
                      <td style={{ padding: "11px 20px", fontFamily: mono, color: C.cinzaEscuro }}>
                        {dataBr(r.data)}
                      </td>
                      <td style={{ padding: "11px 10px", fontWeight: 500 }}>
                        {r.fornecedor || "—"}
                      </td>
                      <td style={{ padding: "11px 10px", color: C.cinzaEscuro }}>
                        {r.categoria || "—"}
                      </td>
                      <td style={{ padding: "11px 10px", color: C.cinza, fontSize: 11.5 }}>
                        {r.observacao || "—"}
                      </td>
                      <td style={{ padding: "11px 10px", textAlign: "center" }}>
                        <span style={seloStyle("#EDF3ED", C.verde)}>Recebido</span>
                      </td>
                      <td
                        style={{
                          padding: "11px 20px",
                          textAlign: "right",
                          fontFamily: mono,
                          fontWeight: 600,
                          color: C.verde,
                        }}
                      >
                        R$ {fmt(r.v)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div
                style={{
                  padding: "14px 20px",
                  borderTop: `1px solid ${C.bordaSuave}`,
                  background: C.campo,
                  fontSize: 11.5,
                  color: C.cinza,
                }}
              >
                Cadastre recebimentos futuros pela ação acima ou importe a planilha de vendas.
              </div>
            </div>
          </>
        )}

        {/* ============ ORÇAMENTOS ============ */}
        {aba === "orcamento" && (
          <>
            <div style={cardStyle}>
              <div
                style={{
                  padding: "16px 20px",
                  borderBottom: `1px solid ${C.bordaSuave}`,
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  gap: 16,
                }}
              >
                <div>
                  <h2 style={h2Style}>Orçamento {D?.ano ?? ANO_REF} por grupo</h2>
                  <p style={subStyle}>
                    Compras lançadas consomem o orçado; ao ultrapassar, o financeiro é notificado
                  </p>
                </div>
                <span style={{ fontFamily: mono, fontSize: 13, fontWeight: 600 }}>
                  Orçado ano R$ {fmt(totalAnoPagar)}
                </span>
              </div>
              <div className="rolagem-x" style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: C.campo }}>
                      <th style={{ ...th, padding: "10px 20px" }}>Grupo</th>
                      <th style={{ ...th, textAlign: "right" }}>Orçado ano</th>
                      <th style={{ ...th, textAlign: "right" }}>Comprometido</th>
                      <th style={{ ...th, textAlign: "right" }}>Disponível</th>
                      <th style={{ width: 220 }} />
                      <th style={{ ...th, textAlign: "right", padding: "10px 20px" }}>Consumo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orcamentoRows.map((o) => (
                      <tr
                        key={o.grupo}
                        style={{ borderTop: "1px solid #F4F1EB", background: o.bg }}
                      >
                        <td style={{ padding: "11px 20px", fontWeight: 600 }}>{o.grupo}</td>
                        <td style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}>
                          {fmt(o.orcado)}
                        </td>
                        <td style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}>
                          {fmt(o.usado)}
                        </td>
                        <td
                          style={{
                            padding: "11px 10px",
                            textAlign: "right",
                            fontFamily: mono,
                            fontWeight: 600,
                            color: o.cor,
                          }}
                        >
                          {fmt(o.saldo)}
                        </td>
                        <td style={{ padding: "11px 10px" }}>
                          <div
                            style={{
                              height: 6,
                              background: "#F0ECE5",
                              borderRadius: 99,
                              overflow: "hidden",
                            }}
                          >
                            <div
                              style={{
                                height: "100%",
                                width: `${Math.min(100, o.pct).toFixed(1)}%`,
                                background: o.cor,
                                borderRadius: 99,
                              }}
                            />
                          </div>
                        </td>
                        <td
                          style={{
                            padding: "11px 20px",
                            textAlign: "right",
                            fontFamily: mono,
                            color: o.cor,
                          }}
                        >
                          {o.pct.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div
              style={{
                ...cardStyle,
                padding: 20,
                display: "flex",
                flexDirection: "column",
                gap: 14,
                overflow: "visible",
              }}
            >
              <div>
                <h2 style={h2Style}>Lançar compra contra o orçamento</h2>
                <p style={subStyle}>
                  Se o valor ultrapassar o orçado do grupo, é obrigatório justificar
                </p>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
                <label
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    flex: 1,
                    minWidth: 200,
                  }}
                >
                  <span
                    style={{
                      fontSize: 9,
                      letterSpacing: "0.16em",
                      textTransform: "uppercase",
                      color: C.cinza,
                      fontWeight: 700,
                    }}
                  >
                    Grupo
                  </span>
                  <select
                    value={compra.grupo}
                    onChange={(e) => setCompra({ ...compra, grupo: e.target.value })}
                    style={{ ...inputStyle, height: 40, cursor: "pointer" }}
                  >
                    {(D.previsao ?? []).map((g) => (
                      <option key={g.grupo} value={g.grupo}>
                        {g.grupo}
                      </option>
                    ))}
                  </select>
                </label>
                <label
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    flex: 1,
                    minWidth: 160,
                  }}
                >
                  <span
                    style={{
                      fontSize: 9,
                      letterSpacing: "0.16em",
                      textTransform: "uppercase",
                      color: C.cinza,
                      fontWeight: 700,
                    }}
                  >
                    Valor da compra (R$)
                  </span>
                  <input
                    value={compra.valor}
                    onChange={(e) => setCompra({ ...compra, valor: e.target.value })}
                    placeholder="0,00"
                    style={{ ...inputStyle, height: 40, fontFamily: mono }}
                  />
                </label>
                <label
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    flex: 2,
                    minWidth: 240,
                  }}
                >
                  <span
                    style={{
                      fontSize: 9,
                      letterSpacing: "0.16em",
                      textTransform: "uppercase",
                      color: C.cinza,
                      fontWeight: 700,
                    }}
                  >
                    Justificativa
                  </span>
                  <input
                    value={compra.obs}
                    onChange={(e) => setCompra({ ...compra, obs: e.target.value })}
                    placeholder="Obrigatória em caso de estouro"
                    style={{ ...inputStyle, height: 40 }}
                  />
                </label>
                <button
                  onClick={lancarCompra}
                  style={{
                    height: 40,
                    padding: "0 18px",
                    border: "none",
                    borderRadius: 10,
                    background: C.verde,
                    color: "#fff",
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: "0.09em",
                    textTransform: "uppercase",
                    cursor: "pointer",
                  }}
                >
                  Lançar compra
                </button>
              </div>
              {alertaCompra && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "12px 14px",
                    borderRadius: 10,
                    background: "#FCEFD6",
                    border: "1px solid #E9C685",
                    fontSize: 12.5,
                    color: "#8A5A15",
                  }}
                >
                  {alertaCompra}
                </div>
              )}
            </div>
          </>
        )}

        {/* ============ FINANCIAMENTOS ============ */}
        {aba === "financ" && (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(250px,1fr))",
                gap: 14,
              }}
            >
              {[
                {
                  label: `Compromisso ${ANO_REF}`,
                  valor: `R$ ${fmt(compromissoAno)}`,
                  sub: `${(D.financiamentos ?? []).length} operações ativas`,
                  cor: C.azul,
                },
                {
                  label: `Já pago em ${ANO_REF}`,
                  valor: `R$ ${fmt(pagoFinanc)}`,
                  sub: "Baixas conciliadas no extrato",
                  cor: C.verde,
                },
                {
                  label: "Saldo a pagar",
                  valor: `R$ ${fmt(compromissoAno - pagoFinanc)}`,
                  sub: "Restante do exercício",
                  cor: C.ambar,
                },
              ].map((k) => (
                <div
                  key={k.label}
                  style={{
                    ...cardStyle,
                    padding: "16px 18px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 9,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 3, background: k.cor }} />
                    <span
                      style={{
                        fontSize: 9,
                        letterSpacing: "0.16em",
                        textTransform: "uppercase",
                        color: C.cinza,
                        fontWeight: 600,
                      }}
                    >
                      {k.label}
                    </span>
                  </div>
                  <div
                    style={{
                      fontFamily: mono,
                      fontSize: 23,
                      fontWeight: 600,
                      letterSpacing: "-0.03em",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {k.valor}
                  </div>
                  <div style={{ fontSize: 11, color: C.cinza }}>{k.sub}</div>
                </div>
              ))}
            </div>
            <div style={cardStyle}>
              <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.bordaSuave}` }}>
                <h2 style={h2Style}>Despesas bancárias · contratos</h2>
                <p style={subStyle}>
                  Parcelas anuais por operação — valores podem sofrer alteração conforme taxas
                </p>
              </div>
              <div style={{ overflow: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    fontSize: 12,
                    minWidth: 1240,
                    borderCollapse: "collapse",
                  }}
                >
                  <thead>
                    <tr style={{ background: C.campo }}>
                      <th
                        style={{
                          ...th,
                          padding: "10px 18px",
                          borderBottom: `1px solid ${C.borda}`,
                        }}
                      >
                        Banco
                      </th>
                      <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>Operação</th>
                      <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>
                        Item financiado
                      </th>
                      <th
                        style={{ ...th, textAlign: "right", borderBottom: `1px solid ${C.borda}` }}
                      >
                        Contrato
                      </th>
                      <th
                        style={{ ...th, textAlign: "center", borderBottom: `1px solid ${C.borda}` }}
                      >
                        Dia base
                      </th>
                      {anos.map((a) => (
                        <th
                          key={a}
                          style={{
                            ...th,
                            textAlign: "right",
                            padding: "10px 8px",
                            borderBottom: `1px solid ${C.borda}`,
                          }}
                        >
                          {a}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(D.financiamentos ?? []).map((f) => (
                      <tr key={f.titulo} style={{ borderTop: "1px solid #F4F1EB" }}>
                        <td style={{ padding: "9px 18px", fontWeight: 600, whiteSpace: "nowrap" }}>
                          {f.banco}
                        </td>
                        <td
                          style={{
                            padding: "9px 8px",
                            fontFamily: mono,
                            color: C.cinzaEscuro,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {f.titulo}
                        </td>
                        <td style={{ padding: "9px 8px", color: C.cinzaEscuro }}>{f.item}</td>
                        <td style={{ padding: "9px 8px", textAlign: "right", fontFamily: mono }}>
                          {fmt(f.valor_contrato)}
                        </td>
                        <td
                          style={{
                            padding: "9px 8px",
                            textAlign: "center",
                            color: "#78716C",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {f.dia_base}
                        </td>
                        {anos.map((a) => (
                          <td
                            key={a}
                            style={{
                              padding: "9px 8px",
                              textAlign: "right",
                              fontFamily: mono,
                              color: f.parcelas?.[String(a)] ? C.tinta : "#C6BFB4",
                            }}
                          >
                            {f.parcelas?.[String(a)] ? fmt(f.parcelas[String(a)]) : "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                    <tr style={{ borderTop: `2px solid ${C.borda}`, background: "#F3F6F3" }}>
                      <td
                        colSpan={5}
                        style={{
                          padding: "12px 18px",
                          fontSize: 9,
                          letterSpacing: "0.14em",
                          textTransform: "uppercase",
                          fontWeight: 700,
                        }}
                      >
                        Valor anual
                      </td>
                      {anos.map((a) => (
                        <td
                          key={a}
                          style={{
                            padding: "12px 8px",
                            textAlign: "right",
                            fontFamily: mono,
                            fontWeight: 600,
                          }}
                        >
                          {fmt(
                            (D.financiamentos ?? []).reduce(
                              (s, f) => s + (f.parcelas?.[String(a)] ?? 0),
                              0,
                            ),
                          )}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ============ NOTAS FISCAIS ============ */}
        {aba === "notas" && (
          <div
            className="grid-resp-2"
            style={{ "--colunas": "minmax(0,0.9fr) minmax(0,1.4fr)" } as React.CSSProperties}
          >
            <div style={{ ...cardStyle, padding: 20, overflow: "visible" }}>
              <h2 style={h2Style}>Notas fiscais</h2>
              <p style={{ ...subStyle, marginBottom: 16 }}>
                O PDF é lido automaticamente: fornecedor, CNPJ, número, itens e valores
              </p>
              <div
                onClick={() =>
                  toast.info(
                    "Envie o PDF pela tela de upload de notas — os itens extraídos entram no estoque após validação",
                  )
                }
                style={{
                  border: "1.5px dashed #C6BFB4",
                  borderRadius: 12,
                  background: C.campo,
                  padding: "34px 20px",
                  textAlign: "center",
                  cursor: "pointer",
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  Solte a nota fiscal em PDF
                </div>
                <div style={{ fontSize: 11.5, color: C.cinza }}>
                  os itens extraídos entram no estoque após validação
                </div>
              </div>
              <div
                style={{
                  marginTop: 16,
                  display: "flex",
                  flexDirection: "column",
                  gap: 9,
                  fontSize: 12,
                  color: C.cinzaEscuro,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Boletos do mês aguardando nota</span>
                  <span style={{ fontFamily: mono, fontWeight: 600, color: "#A9741F" }}>
                    {boletosSemNota.length}
                  </span>
                </div>
              </div>
            </div>
            <div style={cardStyle}>
              <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.bordaSuave}` }}>
                <h2 style={{ ...h2Style, margin: 0 }}>Boletos pagos aguardando nota</h2>
              </div>
              <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: C.campo }}>
                    <th style={{ ...th, padding: "10px 20px" }}>Data</th>
                    <th style={th}>Fornecedor</th>
                    <th style={th}>Categoria</th>
                    <th style={{ ...th, textAlign: "right" }}>Valor pago</th>
                    <th style={{ ...th, textAlign: "right", padding: "10px 20px" }}>Nota</th>
                  </tr>
                </thead>
                <tbody>
                  {boletosSemNota.map((n) => (
                    <tr key={n.id} style={{ borderTop: "1px solid #F4F1EB" }}>
                      <td style={{ padding: "11px 20px", fontFamily: mono, color: C.cinzaEscuro }}>
                        {dataBr(n.data)}
                      </td>
                      <td style={{ padding: "11px 10px", fontWeight: 500 }}>
                        {n.fornecedor || "—"}
                      </td>
                      <td style={{ padding: "11px 10px", color: C.cinzaEscuro }}>
                        {n.categoria || "—"}
                      </td>
                      <td style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}>
                        R$ {fmt(n.v)}
                      </td>
                      <td style={{ padding: "11px 20px", textAlign: "right" }}>
                        <span style={seloStyle("#FCEFD6", "#A9741F")}>Anexar</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ============ IMPORTAÇÕES ============ */}
        {aba === "import" && (
          <div
            className="grid-resp-2"
            style={{ "--colunas": "minmax(0,1.1fr) minmax(0,1fr)" } as React.CSSProperties}
          >
            <div style={{ ...cardStyle, padding: 20, overflow: "visible" }}>
              <h2 style={h2Style}>Importar arquivo</h2>
              <p style={{ ...subStyle, marginBottom: 16 }}>
                Extrato bancário (XLSX, CSV, OFX) — as regras de classificação são aplicadas
                automaticamente
              </p>
              <input
                ref={arquivoImportRef}
                type="file"
                accept=".xlsx,.csv,.ofx,.txt"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) importarArquivo(f);
                  e.target.value = "";
                }}
              />
              <div
                onClick={() => arquivoImportRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) importarArquivo(f);
                }}
                style={{
                  border: "1.5px dashed #C6BFB4",
                  borderRadius: 12,
                  background: C.campo,
                  padding: "34px 20px",
                  textAlign: "center",
                  cursor: "pointer",
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  Arraste o arquivo aqui
                </div>
                <div style={{ fontSize: 11.5, color: C.cinza }}>
                  ou clique para selecionar · até 20 MB
                </div>
              </div>
              <div style={{ marginTop: 18, display: "flex", flexDirection: "column", gap: 10 }}>
                <div
                  style={{
                    fontSize: 9,
                    letterSpacing: "0.16em",
                    textTransform: "uppercase",
                    color: C.cinza,
                    fontWeight: 600,
                  }}
                >
                  De → para (extrato bancário)
                </div>
                {[
                  ["Data", "data_lancamento", "02/03/2026"],
                  ["Lançamento", "historico", "Pix - Enviado"],
                  ["Detalhes", "fornecedor", "ENGEDROP SOLUCOES"],
                  ["Valor", "valor + sinal", "-1.802,16"],
                  ["Tipo Lançamento", "tipo (entrada/saída)", "Saída"],
                  ["Coluna F", "categoria", "DEFENSIVOS E INSUMOS"],
                  ["DESCRIÇÃO", "observacao", "FOLHA DE PAGAMENTO"],
                ].map(([col, campo, exemplo]) => (
                  <div
                    key={col}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "9px 12px",
                      border: `1px solid ${C.bordaSuave}`,
                      borderRadius: 10,
                      background: C.campo,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: mono,
                        fontSize: 11.5,
                        color: C.cinzaEscuro,
                        width: 120,
                        flex: "0 0 120px",
                      }}
                    >
                      {col}
                    </span>
                    <span style={{ color: "#B5ADA4" }}>→</span>
                    <span style={{ fontSize: 12, fontWeight: 600 }}>{campo}</span>
                    <span style={{ marginLeft: "auto", fontSize: 10.5, color: C.cinza }}>
                      {exemplo}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div style={{ ...cardStyle, padding: 20, overflow: "visible" }}>
                <h2 style={h2Style}>Regras de classificação</h2>
                <p style={{ ...subStyle, marginBottom: 14 }}>
                  Aplicadas automaticamente na importação, na ordem
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {(D.regras ?? []).map((r) => (
                    <div
                      key={r.contem}
                      style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12 }}
                    >
                      <span
                        style={{
                          fontFamily: mono,
                          fontSize: 11,
                          padding: "3px 7px",
                          borderRadius: 6,
                          background: "#F0ECE5",
                          color: "#3A342F",
                        }}
                      >
                        contém “{r.contem}”
                      </span>
                      <span style={{ color: "#B5ADA4" }}>→</span>
                      <span style={{ fontWeight: 600, color: C.verde }}>{r.categoria}</span>
                      <span
                        style={{
                          marginLeft: "auto",
                          fontFamily: mono,
                          fontSize: 11,
                          color: C.cinza,
                        }}
                      >
                        {r.acertos ?? 0} linhas
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div style={cardStyle}>
                <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.bordaSuave}` }}>
                  <h2 style={{ ...h2Style, margin: 0 }}>Histórico de importações</h2>
                </div>
                <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                  <tbody>
                    {(D.importacoes ?? []).map((i) => {
                      const revisar = i.erros > 0 || i.importados < i.total_registros;
                      return (
                        <tr key={i.id} style={{ borderTop: "1px solid #F4F1EB" }}>
                          <td style={{ padding: "11px 20px" }}>
                            <div style={{ fontWeight: 600 }}>{i.arquivo_nome ?? "—"}</div>
                            <div style={{ fontSize: 11, color: C.cinza }}>
                              {new Date(i.created_at).toLocaleString("pt-BR")}
                            </div>
                          </td>
                          <td
                            style={{
                              padding: "11px 10px",
                              textAlign: "right",
                              fontFamily: mono,
                              color: C.cinzaEscuro,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {i.importados}/{i.total_registros} importadas
                          </td>
                          <td style={{ padding: "11px 20px", textAlign: "right" }}>
                            <span
                              style={
                                revisar
                                  ? seloStyle("#FCEFD6", "#A9741F")
                                  : seloStyle("#EDF3ED", C.verde)
                              }
                            >
                              {revisar ? "Revisar" : "Concluído"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ============ DRAWER NOVO LANÇAMENTO ============ */}
      {novoAberto && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setNovoAberto(false);
          }}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(28,25,23,0.45)",
            zIndex: 60,
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          <div
            style={{
              width: 420,
              maxWidth: "100%",
              background: C.fundo,
              height: "100%",
              display: "flex",
              flexDirection: "column",
              boxShadow: "-8px 0 32px rgba(28,25,23,0.2)",
            }}
          >
            <div
              style={{
                padding: "20px 22px",
                background: "#fff",
                borderBottom: `1px solid ${C.borda}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: 9,
                    letterSpacing: "0.18em",
                    textTransform: "uppercase",
                    color: "#9A928A",
                    marginBottom: 3,
                  }}
                >
                  Financeiro
                </div>
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Novo lançamento</h2>
              </div>
              <button
                onClick={() => setNovoAberto(false)}
                style={{
                  width: 32,
                  height: 32,
                  border: `1px solid ${C.borda}`,
                  borderRadius: 9,
                  background: "#fff",
                  color: C.cinzaEscuro,
                  fontSize: 15,
                  cursor: "pointer",
                }}
              >
                ×
              </button>
            </div>
            <div
              style={{
                padding: "20px 22px",
                display: "flex",
                flexDirection: "column",
                gap: 14,
                overflowY: "auto",
              }}
            >
              <div style={{ display: "flex", gap: 8 }}>
                {(["saida", "entrada"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setNovo({ ...novo, tipo: t })}
                    style={{
                      flex: 1,
                      height: 38,
                      borderRadius: 10,
                      fontSize: 11,
                      fontWeight: 700,
                      letterSpacing: "0.09em",
                      textTransform: "uppercase",
                      cursor: "pointer",
                      border: novo.tipo === t ? "none" : "1px solid #CFC8BE",
                      background: novo.tipo === t ? (t === "saida" ? C.vermelho : C.verde) : "#fff",
                      color: novo.tipo === t ? "#fff" : C.cinzaEscuro,
                    }}
                  >
                    {t === "saida" ? "Saída" : "Entrada"}
                  </button>
                ))}
              </div>
              {(
                [
                  [
                    "Fornecedor / favorecido",
                    <input
                      key="f"
                      value={novo.forn}
                      onChange={(e) => setNovo({ ...novo, forn: e.target.value })}
                      placeholder="Ex.: CAPAL COOPERATIVA"
                      style={{ ...inputStyle, height: 40, background: "#fff", fontSize: 13 }}
                    />,
                  ],
                  [
                    "Valor (R$)",
                    <input
                      key="v"
                      value={novo.valor}
                      onChange={(e) => setNovo({ ...novo, valor: e.target.value })}
                      placeholder="0,00"
                      style={{
                        ...inputStyle,
                        height: 40,
                        background: "#fff",
                        fontSize: 13,
                        fontFamily: mono,
                      }}
                    />,
                  ],
                  [
                    "Data",
                    <input
                      key="d"
                      type="date"
                      value={novo.data}
                      onChange={(e) => setNovo({ ...novo, data: e.target.value })}
                      style={{ ...inputStyle, height: 40, background: "#fff", fontSize: 13 }}
                    />,
                  ],
                  [
                    "Categoria",
                    <select
                      key="c"
                      value={novo.cat}
                      onChange={(e) => setNovo({ ...novo, cat: e.target.value })}
                      style={{
                        ...inputStyle,
                        height: 40,
                        background: "#fff",
                        fontSize: 13,
                        cursor: "pointer",
                      }}
                    >
                      <option value="">— selecione —</option>
                      {D.categorias.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>,
                  ],
                  [
                    "Observação",
                    <input
                      key="o"
                      value={novo.obs}
                      onChange={(e) => setNovo({ ...novo, obs: e.target.value })}
                      placeholder="Ex.: FOLHA DE PAGAMENTO"
                      style={{ ...inputStyle, height: 40, background: "#fff", fontSize: 13 }}
                    />,
                  ],
                ] as [string, React.ReactNode][]
              ).map(([label, campo]) => (
                <label key={label} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span
                    style={{
                      fontSize: 9,
                      letterSpacing: "0.16em",
                      textTransform: "uppercase",
                      color: C.cinza,
                      fontWeight: 600,
                    }}
                  >
                    {label}
                  </span>
                  {campo}
                </label>
              ))}
            </div>
            <div
              style={{
                marginTop: "auto",
                padding: "16px 22px",
                background: "#fff",
                borderTop: `1px solid ${C.borda}`,
                display: "flex",
                gap: 10,
              }}
            >
              <button
                onClick={() => setNovoAberto(false)}
                style={{
                  flex: 1,
                  height: 42,
                  border: "1px solid #CFC8BE",
                  borderRadius: 10,
                  background: "#fff",
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: "0.09em",
                  textTransform: "uppercase",
                  color: "#3A342F",
                  cursor: "pointer",
                }}
              >
                Cancelar
              </button>
              <button
                onClick={salvarNovo}
                disabled={salvando}
                style={{
                  flex: 1.4,
                  height: 42,
                  border: "none",
                  borderRadius: 10,
                  background: C.verde,
                  color: "#fff",
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: "0.09em",
                  textTransform: "uppercase",
                  cursor: "pointer",
                  opacity: salvando ? 0.6 : 1,
                }}
              >
                {salvando ? "Salvando…" : "Salvar lançamento"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
