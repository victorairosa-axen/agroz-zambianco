import { C, cardStyle, dataBr, fmt, h2Style, mono, seloStyle, subStyle, th } from "./comum";
import type { Financeiro } from "./useFinanceiro";

export function AbaReceber({ fin }: { fin: Financeiro }) {
  const { calc, entradas, entradasMes, maiorEntrada, novo, periodoLabel, setNovo, setNovoAberto } =
    fin;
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
                <td style={{ padding: "11px 10px", fontWeight: 500 }}>{r.fornecedor || "—"}</td>
                <td style={{ padding: "11px 10px", color: C.cinzaEscuro }}>{r.categoria || "—"}</td>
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
  );
}
