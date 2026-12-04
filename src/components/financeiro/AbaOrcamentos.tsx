import { ANO_REF, C, cardStyle, fmt, h2Style, mono, subStyle, th } from "./comum";
import type { Financeiro } from "./useFinanceiro";

export function AbaOrcamentos({ fin }: { fin: Financeiro }) {
  const {
    D,
    alertaCompra,
    compra,
    inputStyle,
    lancarCompra,
    orcamentoRows,
    setCompra,
    totalAnoPagar,
  } = fin;
  return (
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
                <tr key={o.grupo} style={{ borderTop: "1px solid #F4F1EB", background: o.bg }}>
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
          <p style={subStyle}>Se o valor ultrapassar o orçado do grupo, é obrigatório justificar</p>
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
  );
}
