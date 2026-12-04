import { ANO_REF, C, cardStyle, fmt, h2Style, mono, subStyle, th } from "./comum";
import type { Financeiro } from "./useFinanceiro";

export function AbaFinanciamentos({ fin }: { fin: Financeiro }) {
  const { D, anos, compromissoAno, pagoFinanc } = fin;
  return (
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
                <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>Item financiado</th>
                <th style={{ ...th, textAlign: "right", borderBottom: `1px solid ${C.borda}` }}>
                  Contrato
                </th>
                <th style={{ ...th, textAlign: "center", borderBottom: `1px solid ${C.borda}` }}>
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
  );
}
