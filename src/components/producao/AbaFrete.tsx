import { C, mono } from "@/components/producao/grade";
import { cardStyle, fmt, h2Style, num, subStyle, th } from "./comum";
import type { Producao } from "./useProducao";

export function AbaFrete({ fin }: { fin: Producao }) {
  const { D } = fin;
  return (
    <div style={cardStyle}>
      <div
        style={{
          padding: "16px 20px",
          borderBottom: `1px solid ${C.bordaSuave}`,
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div>
          <h2 style={{ ...h2Style, margin: 0 }}>Frete por caminhão</h2>
          <p style={subStyle}>Consolidação da aba FRETE — peso transportado e valor por tonelada</p>
        </div>
        <span style={{ fontSize: 11, color: C.cinza, fontFamily: mono }}>
          Total R$ {fmt(D.frete.reduce((a, f) => a + num(f.valor_total), 0))}
        </span>
      </div>
      <div className="rolagem-x" style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: C.campo }}>
              <th style={{ ...th, padding: "10px 20px" }}>Placa</th>
              <th style={th}>Motorista</th>
              <th style={th}>Pesos por cultura (kg)</th>
              <th style={{ ...th, textAlign: "right" }}>Toneladas</th>
              <th style={{ ...th, textAlign: "right" }}>R$ / ton</th>
              <th style={{ ...th, textAlign: "right", padding: "10px 20px" }}>Total</th>
            </tr>
          </thead>
          <tbody>
            {D.frete.map((f) => (
              <tr key={f.id} style={{ borderTop: "1px solid #F1EDE6" }}>
                <td style={{ padding: "11px 20px", fontFamily: mono, fontWeight: 700 }}>
                  {f.placa}
                </td>
                <td style={{ padding: "11px 10px" }}>{f.motorista ?? "—"}</td>
                <td style={{ padding: "11px 10px", fontSize: 11.5, color: C.cinzaEscuro }}>
                  {Object.entries(f.pesos_por_cultura ?? {})
                    .filter(([, v]) => v > 0)
                    .map(([k, v]) => `${k} ${fmt(v, 0)}`)
                    .join(" · ") || "—"}
                </td>
                <td style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}>
                  {fmt(f.toneladas, 3)}
                </td>
                <td
                  style={{
                    padding: "11px 10px",
                    textAlign: "right",
                    fontFamily: mono,
                    color: C.cinzaEscuro,
                  }}
                >
                  {fmt(f.valor_tonelada)}
                </td>
                <td
                  style={{
                    padding: "11px 20px",
                    textAlign: "right",
                    fontFamily: mono,
                    fontWeight: 600,
                  }}
                >
                  {fmt(f.valor_total)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ borderTop: `2px solid ${C.borda}`, background: C.campo }}>
              <td style={{ padding: "11px 20px", fontWeight: 700 }} colSpan={3}>
                {D.frete.length} caminhões
              </td>
              <td
                style={{
                  padding: "11px 10px",
                  textAlign: "right",
                  fontFamily: mono,
                  fontWeight: 700,
                }}
              >
                {fmt(
                  D.frete.reduce((a, f) => a + num(f.toneladas), 0),
                  3,
                )}
              </td>
              <td />
              <td
                style={{
                  padding: "11px 20px",
                  textAlign: "right",
                  fontFamily: mono,
                  fontWeight: 700,
                }}
              >
                {fmt(D.frete.reduce((a, f) => a + num(f.valor_total), 0))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {D.frete.length === 0 && (
        <div style={{ padding: 28, textAlign: "center", color: C.cinza, fontSize: 12.5 }}>
          Sem frete registrado nesta safra.
        </div>
      )}
    </div>
  );
}
