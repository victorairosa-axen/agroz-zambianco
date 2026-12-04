import { C, mono } from "@/components/producao/grade";
import { cardStyle, compact, dataBr, fmt, h2Style, inputStyle, subStyle, th } from "./comum";
import type { Producao } from "./useProducao";

export function AbaCronograma({ fin }: { fin: Producao }) {
  const {
    D,
    anoIntegra,
    grupoIntegra,
    integrarComFinanceiro,
    salvando,
    setAnoIntegra,
    setGrupoIntegra,
  } = fin;
  return (
    <>
      <div style={cardStyle}>
        <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.bordaSuave}` }}>
          <h2 style={{ ...h2Style, margin: 0 }}>Vencimentos por mês</h2>
          <p style={subStyle}>
            O que a safra {D.safra.codigo} compromete, pelo vencimento negociado com cada fornecedor
          </p>
        </div>
        <div className="rolagem-x" style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: C.campo }}>
                <th style={{ ...th, padding: "10px 20px" }}>Ano</th>
                {D.meses.map((m) => (
                  <th key={m} style={{ ...th, textAlign: "right" }}>
                    {m}
                  </th>
                ))}
                <th style={{ ...th, textAlign: "right", padding: "10px 20px" }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {D.cronograma_matriz.map((linha) => (
                <tr key={linha.ano} style={{ borderTop: "1px solid #F1EDE6" }}>
                  <td style={{ padding: "11px 20px", fontWeight: 700, fontFamily: mono }}>
                    {linha.ano}
                  </td>
                  {linha.meses.map((v, i) => (
                    <td
                      key={i}
                      style={{
                        padding: "11px 8px",
                        textAlign: "right",
                        fontFamily: mono,
                        fontSize: 11.5,
                        color: v > 0 ? C.tinta : "#CFC8BE",
                      }}
                    >
                      {v > 0 ? compact(v) : "—"}
                    </td>
                  ))}
                  <td
                    style={{
                      padding: "11px 20px",
                      textAlign: "right",
                      fontFamily: mono,
                      fontWeight: 700,
                    }}
                  >
                    {fmt(linha.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {D.cronograma_matriz.length === 0 && (
          <div style={{ padding: 28, textAlign: "center", color: C.cinza, fontSize: 12.5 }}>
            Nenhum vencimento lançado — a safra ainda não tem insumos com data de pagamento.
          </div>
        )}
      </div>

      <div
        style={{
          ...cardStyle,
          padding: "18px 20px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-end",
          gap: 16,
          overflow: "visible",
        }}
      >
        <div style={{ flex: 1, minWidth: 260 }}>
          <h2 style={h2Style}>Levar para o contas a pagar</h2>
          <p style={subStyle}>
            Projeta os vencimentos do ano escolhido na matriz grupo × mês da tela Financeiro.
            Regravar substitui o grupo, sem duplicar.
          </p>
        </div>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 120 }}>
          <span
            style={{
              fontSize: 9,
              letterSpacing: "0.16em",
              textTransform: "uppercase",
              color: C.cinza,
              fontWeight: 700,
            }}
          >
            Ano
          </span>
          <select
            value={anoIntegra}
            onChange={(e) => setAnoIntegra(Number(e.target.value))}
            style={{ ...inputStyle, cursor: "pointer" }}
          >
            {(D.cronograma_matriz.length
              ? D.cronograma_matriz.map((l) => l.ano)
              : [anoIntegra]
            ).map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 180 }}>
          <span
            style={{
              fontSize: 9,
              letterSpacing: "0.16em",
              textTransform: "uppercase",
              color: C.cinza,
              fontWeight: 700,
            }}
          >
            Grupo no financeiro
          </span>
          <input
            value={grupoIntegra}
            onChange={(e) => setGrupoIntegra(e.target.value.toUpperCase())}
            style={inputStyle}
          />
        </label>
        <button
          onClick={integrarComFinanceiro}
          disabled={salvando || D.cronograma_matriz.length === 0}
          style={{
            height: 38,
            padding: "0 18px",
            border: "none",
            borderRadius: 10,
            background: D.cronograma_matriz.length === 0 ? "#CFC8BE" : C.verde,
            color: "#fff",
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.09em",
            textTransform: "uppercase",
            cursor: D.cronograma_matriz.length === 0 ? "not-allowed" : "pointer",
          }}
        >
          {salvando ? "Integrando…" : "Integrar ao financeiro"}
        </button>
      </div>

      <div style={cardStyle}>
        <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.bordaSuave}` }}>
          <h2 style={{ ...h2Style, margin: 0 }}>Vencimentos detalhados</h2>
          <p style={subStyle}>Por data e fornecedor</p>
        </div>
        <div style={{ maxHeight: 460, overflow: "auto" }}>
          <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: C.campo, position: "sticky", top: 0, zIndex: 2 }}>
                <th
                  style={{
                    ...th,
                    padding: "10px 20px",
                    borderBottom: `1px solid ${C.borda}`,
                  }}
                >
                  Vencimento
                </th>
                <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>Fornecedor</th>
                <th style={{ ...th, textAlign: "right", borderBottom: `1px solid ${C.borda}` }}>
                  Itens
                </th>
                <th
                  style={{
                    ...th,
                    textAlign: "right",
                    padding: "10px 20px",
                    borderBottom: `1px solid ${C.borda}`,
                  }}
                >
                  Valor
                </th>
              </tr>
            </thead>
            <tbody>
              {D.cronograma.map((v, i) => (
                <tr
                  key={`${v.vencimento}-${v.empresa}-${i}`}
                  style={{ borderTop: "1px solid #F1EDE6" }}
                >
                  <td style={{ padding: "11px 20px", fontFamily: mono }}>{dataBr(v.vencimento)}</td>
                  <td style={{ padding: "11px 10px", fontWeight: 500 }}>{v.empresa}</td>
                  <td
                    style={{
                      padding: "11px 10px",
                      textAlign: "right",
                      fontFamily: mono,
                      color: C.cinzaEscuro,
                    }}
                  >
                    {v.itens}
                  </td>
                  <td
                    style={{
                      padding: "11px 20px",
                      textAlign: "right",
                      fontFamily: mono,
                      fontWeight: 600,
                    }}
                  >
                    {fmt(v.valor)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
