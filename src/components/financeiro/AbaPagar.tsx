import {
  ANO_REF,
  C,
  cardStyle,
  compact,
  fmt,
  h2Style,
  mono,
  parseValorBr,
  subStyle,
  th,
} from "./comum";
import type { Financeiro } from "./useFinanceiro";

export function AbaPagar({ fin }: { fin: Financeiro }) {
  const { D, MESES, editarCelula, financMesArr, mesRef, totaisMes, totalAnoPagar } = fin;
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
            <h2 style={h2Style}>Contas a pagar e gastos fixos · {D?.ano ?? ANO_REF}</h2>
            <p style={subStyle}>
              Edite uma célula e pressione Enter para salvar o valor previsto do mês
            </p>
          </div>
          <span style={{ fontFamily: mono, fontSize: 13, fontWeight: 600, whiteSpace: "nowrap" }}>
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
  );
}
