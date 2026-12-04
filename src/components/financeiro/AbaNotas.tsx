import { toast } from "sonner";
import { C, cardStyle, dataBr, fmt, h2Style, mono, seloStyle, subStyle, th } from "./comum";
import type { Financeiro } from "./useFinanceiro";

export function AbaNotas({ fin }: { fin: Financeiro }) {
  const { boletosSemNota } = fin;
  return (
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
                <td style={{ padding: "11px 10px", fontWeight: 500 }}>{n.fornecedor || "—"}</td>
                <td style={{ padding: "11px 10px", color: C.cinzaEscuro }}>{n.categoria || "—"}</td>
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
  );
}
