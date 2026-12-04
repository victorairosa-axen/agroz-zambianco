// Financeiro — Fluxo de caixa e contas (port da tela Financeiro.dc.html)
// Abas: visão geral, extrato/classificação, contas a pagar (matriz + CAPAL),
// contas a receber, orçamentos, financiamentos, notas fiscais e importações.
// As abas ficam em @/components/financeiro/ (estado e derivações em useFinanceiro).

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { FinanceiroCapal } from "@/components/capal/FinanceiroCapal";
import { ABAS, C, TITULOS, cardStyle, mono } from "@/components/financeiro/comum";
import { useFinanceiro } from "@/components/financeiro/useFinanceiro";
import { AbaVisaoGeral } from "@/components/financeiro/AbaVisaoGeral";
import { AbaExtrato } from "@/components/financeiro/AbaExtrato";
import { AbaPagar } from "@/components/financeiro/AbaPagar";
import { AbaReceber } from "@/components/financeiro/AbaReceber";
import { AbaOrcamentos } from "@/components/financeiro/AbaOrcamentos";
import { AbaFinanciamentos } from "@/components/financeiro/AbaFinanciamentos";
import { AbaNotas } from "@/components/financeiro/AbaNotas";
import { AbaImportacoes } from "@/components/financeiro/AbaImportacoes";

export const Route = createFileRoute("/financeiro")({
  validateSearch: (search: Record<string, unknown>): { aba: string } => ({
    aba: typeof search["aba"] === "string" ? search["aba"] : "geral",
  }),
  component: FinanceiroFluxo,
});

function FinanceiroFluxo() {
  const navigate = useNavigate();
  const fin = useFinanceiro(navigate, Route.useSearch());
  if (fin.estado === "tela") return fin.tela;
  const {
    D,
    aba,
    filtros,
    inputStyle,
    irPara,
    novo,
    novoAberto,
    salvando,
    salvarNovo,
    semCategoria,
    setNovo,
    setNovoAberto,
  } = fin;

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
            display: aba === "capal" ? "none" : "flex",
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
        {aba === "geral" && <AbaVisaoGeral fin={fin} />}

        {/* ============ EXTRATO ============ */}
        {aba === "extrato" && <AbaExtrato fin={fin} />}

        {/* ============ CONTAS A PAGAR ============ */}
        {aba === "pagar" && <AbaPagar fin={fin} />}

        {/* ============ CONTAS A RECEBER ============ */}
        {aba === "receber" && <AbaReceber fin={fin} />}

        {/* ============ CAPAL ============ */}
        {aba === "capal" && <FinanceiroCapal />}

        {/* ============ ORÇAMENTOS ============ */}
        {aba === "orcamento" && <AbaOrcamentos fin={fin} />}

        {/* ============ FINANCIAMENTOS ============ */}
        {aba === "financ" && <AbaFinanciamentos fin={fin} />}

        {/* ============ NOTAS FISCAIS ============ */}
        {aba === "notas" && <AbaNotas fin={fin} />}

        {/* ============ IMPORTAÇÕES ============ */}
        {aba === "import" && <AbaImportacoes fin={fin} />}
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
