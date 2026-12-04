import { ANO_REF, C, cardStyle, compact, fmt, h2Style, mono, subStyle, th } from "./comum";
import type { Financeiro } from "./useFinanceiro";

export function AbaVisaoGeral({ fin }: { fin: Financeiro }) {
  const {
    D,
    MESES,
    catList,
    grupoRows,
    kpis,
    maxBar,
    maxCat,
    mesRef,
    paleta,
    periodoLabel,
    previstoPorMes,
    realizadoPorMes,
    saidas,
  } = fin;
  return (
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
              <p style={subStyle}>Contas a pagar + financiamentos contra o extrato conciliado</p>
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
                <span style={{ width: 10, height: 10, borderRadius: 3, background: C.verde }} />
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
                  <span style={{ fontSize: 11.5, fontWeight: 500, color: "#3A342F" }}>{nome}</span>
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
          <h2 style={{ ...h2Style, margin: 0 }}>Orçado × realizado por grupo — {periodoLabel}</h2>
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
  );
}
