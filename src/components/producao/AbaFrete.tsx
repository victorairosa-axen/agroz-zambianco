import { motion } from "motion/react";
import { Truck } from "lucide-react";
import { mono } from "@/components/producao/grade";
import { BarraProgresso, Superficie } from "@/visual";
import { fmt, linhaStyle, num, th } from "./comum";
import type { Producao } from "./useProducao";

export function AbaFrete({ fin }: { fin: Producao }) {
  const { D, filtrandoProdutor } = fin;
  const totalValor = D.frete.reduce((a, f) => a + num(f.valor_total), 0);
  const totalTon = D.frete.reduce((a, f) => a + num(f.toneladas), 0);
  return (
    <Superficie
      titulo="Frete por caminhão"
      subtitulo={
        filtrandoProdutor
          ? "Consolidação da aba FRETE (safra inteira: o frete é por caminhão e não se divide por produtor)"
          : "Consolidação da aba FRETE — peso transportado e valor por tonelada"
      }
      icone={<Truck className="size-4" />}
      acoes={
        <span className="font-display texto-pequeno font-semibold tabular text-ink-2">
          Total R$ {fmt(totalValor)}
        </span>
      }
      className="overflow-hidden"
    >
      <div className="rolagem-x -mx-4 -mb-3.5 border-t border-[var(--sup-linha)]">
        <table style={{ width: "100%", minWidth: 760, fontSize: 12.5, borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "var(--surface-sunk)" }}>
              <th style={{ ...th, padding: "10px 16px" }}>Placa</th>
              <th style={th}>Motorista</th>
              <th style={th}>Pesos por cultura (kg)</th>
              <th style={{ ...th, textAlign: "right" }}>Toneladas</th>
              <th style={{ ...th, width: "16%", minWidth: 110 }}>Parte do peso</th>
              <th style={{ ...th, textAlign: "right" }}>R$ / ton</th>
              <th style={{ ...th, textAlign: "right", padding: "10px 16px" }}>Total</th>
            </tr>
          </thead>
          <tbody>
            {D.frete.map((f, i) => (
              <motion.tr
                key={f.id}
                className="tab-linha"
                style={linhaStyle}
                initial={i < 30 ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.3, delay: Math.min(i, 30) * 0.02 }}
              >
                <td style={{ padding: "11px 16px", fontFamily: mono, fontWeight: 700 }}>
                  {f.placa}
                </td>
                <td style={{ padding: "11px 10px" }}>{f.motorista ?? "—"}</td>
                <td style={{ padding: "8px 10px" }}>
                  {Object.entries(f.pesos_por_cultura ?? {}).filter(([, v]) => v > 0).length ? (
                    <span className="flex flex-wrap gap-1">
                      {Object.entries(f.pesos_por_cultura ?? {})
                        .filter(([, v]) => v > 0)
                        .map(([k, v]) => (
                          <span
                            key={k}
                            className="inline-flex h-[22px] items-center gap-1 rounded-full bg-[rgba(28,25,23,.05)] px-2 text-[11px] text-ink-2"
                          >
                            {k}
                            <b className="font-display font-semibold tabular text-ink">
                              {fmt(v, 0)}
                            </b>
                          </span>
                        ))}
                    </span>
                  ) : (
                    <span className="text-ink-3">—</span>
                  )}
                </td>
                <td style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}>
                  {fmt(f.toneladas, 3)}
                </td>
                <td style={{ padding: "11px 10px" }}>
                  <BarraProgresso
                    valor={totalTon > 0 ? (num(f.toneladas) / totalTon) * 100 : 0}
                    altura={7}
                    rotulo={`Parte de ${f.placa} no peso transportado`}
                  />
                </td>
                <td
                  style={{
                    padding: "11px 10px",
                    textAlign: "right",
                    fontFamily: mono,
                    color: "var(--ink-3)",
                  }}
                >
                  {fmt(f.valor_tonelada)}
                </td>
                <td
                  style={{
                    padding: "11px 16px",
                    textAlign: "right",
                    fontFamily: mono,
                    fontWeight: 600,
                  }}
                >
                  {fmt(f.valor_total)}
                </td>
              </motion.tr>
            ))}
          </tbody>
          <tfoot>
            <tr
              style={{
                borderTop: "1px solid var(--border-strong)",
                background: "var(--surface-sunk)",
              }}
            >
              <td
                style={{ padding: "11px 16px", fontWeight: 700, color: "var(--ink-3)" }}
                colSpan={3}
              >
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
                {fmt(totalTon, 3)}
              </td>
              <td />
              <td />
              <td
                style={{
                  padding: "11px 16px",
                  textAlign: "right",
                  fontFamily: mono,
                  fontWeight: 700,
                }}
              >
                {fmt(totalValor)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {D.frete.length === 0 && (
        <div className="vazio texto-pequeno text-ink-3">Sem frete registrado nesta safra.</div>
      )}
    </Superficie>
  );
}
