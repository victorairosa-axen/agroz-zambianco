import { useMemo, useState } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { toast } from "sonner";
import { CloudOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EsqueletoCartoes, EsqueletoTabela } from "@/visual";
import type { useNavigate } from "@tanstack/react-router";
import { ANO_REF, C, DadosFluxo, MAP_GRUPO, fmt, parseValorBr } from "./comum";
import { TODAS_AS_CONTAS, opcoesFiltroConta, passaFiltroConta } from "./filtroConta";

/** Estado, dados e derivações da tela (separado da rota sem mudar a lógica). */
export function useFinanceiro(navigate: ReturnType<typeof useNavigate>, rota: { aba: string }) {
  const { aba } = rota;
  const [versaoTitulos, setVersaoTitulos] = useState(0);
  const irPara = (a: string) => navigate({ to: "/financeiro", search: { aba: a } });

  const {
    data: D,
    mutate,
    error,
  } = useSWR<DadosFluxo>(`/financeiro/fluxo/dados?ano=${ANO_REF}`, apiFetch);

  const [mesRef, setMesRef] = useState(() => new Date().getMonth() + 1);
  const [conta, setConta] = useState(TODAS_AS_CONTAS);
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

  // As mutações devolvem se deram certo (só para o estado visual de salvar); a gravação não mudou.
  // `silencioso` só omite os avisos, para a classificação em lote mostrar um resumo único.
  async function classificar(id: string, categoria: string, silencioso = false) {
    try {
      await apiFetch(`/financeiro/fluxo/extrato/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ categoria: categoria || null }),
      });
      mutate();
      if (!silencioso)
        toast.success(categoria ? `Categoria atualizada para ${categoria}` : "Categoria removida");
      return true;
    } catch (e) {
      if (!silencioso) toast.error(`Falha ao classificar: ${(e as Error).message}`);
      return false;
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
      return true;
    } catch (e) {
      toast.error(`Falha ao salvar previsão: ${(e as Error).message}`);
      return false;
    }
  }

  async function salvarNovo() {
    const valor = parseValorBr(novo.valor);
    if (!novo.forn || !valor) {
      toast.error("Informe fornecedor e valor");
      return false;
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
      return true;
    } catch (e) {
      toast.error(`Falha ao salvar: ${(e as Error).message}`);
      return false;
    } finally {
      setSalvando(false);
    }
  }

  async function lancarCompra() {
    const valor = parseValorBr(compra.valor);
    if (!valor) {
      setAlertaCompra("Informe o valor da compra.");
      return false;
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
      return true;
    } catch (e) {
      setAlertaCompra((e as Error).message);
      return false;
    }
  }

  // ---------- estados de carregamento ----------

  if (error) {
    return {
      estado: "tela" as const,
      tela: (
        <div className="flex justify-center px-4 py-10">
          <div className="sup vazio max-w-xl" role="alert">
            <span className="vazio__icone" aria-hidden>
              <CloudOff size={22} />
            </span>
            <b className="font-display text-[15px] text-ink">
              Não foi possível carregar os dados do Financeiro.
            </b>
            <span className="texto-pequeno text-ink-3">{String((error as Error).message)}</span>
            <span className="texto-pequeno text-ink-3">
              Verifique a conexão com o Supabase (variáveis{" "}
              <code className="rounded bg-surface-sunk px-1.5 py-px text-ink-2">SUPABASE_URL</code>{" "}
              e chave de acesso) e tente novamente.
            </span>
            <Button variant="outline" className="mt-3" onClick={() => mutate()}>
              Tentar novamente
            </Button>
          </div>
        </div>
      ),
    };
  }
  if (!D) {
    return {
      estado: "tela" as const,
      tela: (
        <div className="flex flex-col gap-5 py-2" aria-busy>
          <span className="sr-only">Carregando dados do financeiro…</span>
          <EsqueletoCartoes quantos={4} rotulo="Carregando dados do financeiro" />
          <EsqueletoTabela linhas={7} colunas={5} rotulo="Carregando tabela do financeiro" />
        </div>
      ),
    };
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
    if (!passaFiltroConta(r.conta_id, conta)) return false;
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
      opcoes: opcoesFiltroConta(D.contas_bancarias ?? [], calc.extrato),
      onChange: (v: string) => {
        setConta(v);
        setLimit(50);
      },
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
  return {
    estado: "ok" as const,
    navigate,
    aba,
    versaoTitulos,
    setVersaoTitulos,
    irPara,
    D,
    mutate,
    error,
    mesRef,
    setMesRef,
    conta,
    setConta,
    q,
    setQ,
    filtroCat,
    setFiltroCat,
    filtroTipo,
    setFiltroTipo,
    limit,
    setLimit,
    novoAberto,
    setNovoAberto,
    novo,
    setNovo,
    compra,
    setCompra,
    alertaCompra,
    setAlertaCompra,
    salvando,
    setSalvando,
    MESES,
    periodoLabel,
    calc,
    classificar,
    editarCelula,
    salvarNovo,
    lancarCompra,
    doMes,
    entradas,
    saidas,
    financMesArr,
    previstoPorMes,
    realizadoPorMes,
    porCat,
    realizadoAnoCat,
    comprasPorGrupo,
    semCategoria,
    previstoMes,
    kpis,
    maxBar,
    catList,
    maxCat,
    paleta,
    grupoRows,
    filtrados,
    somaEnt,
    somaSai,
    totaisMes,
    totalAnoPagar,
    anos,
    compromissoAno,
    pagoFinanc,
    entradasMes,
    maiorEntrada,
    orcamentoRows,
    boletosSemNota,
    filtros,
    inputStyle,
  };
}

export type Financeiro = Extract<ReturnType<typeof useFinanceiro>, { estado: "ok" }>;
