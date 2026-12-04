import { motion } from "motion/react";
import { Database, FileUp } from "lucide-react";
import { AssistenteImportacao } from "@/components/importacao/AssistenteImportacao";
import { mono } from "@/components/producao/grade";
import { Selo, Superficie } from "@/visual";
import { SELO_PADRAO, STATUS_SELO, fmt, linhaStyle, num, th } from "./comum";
import type { Producao } from "./useProducao";

export function AbaImportacoes({ fin }: { fin: Producao }) {
  const { arquivoPendente, irPara, mutarSafras, mutate, safraId, safras } = fin;
  return (
    <>
      <Superficie
        titulo="Importar planilha de safra"
        subtitulo="Envie um CSV ou XLSX com glebas (RESUMO), aplicações de insumos, colheita ou frete. Em planilhas com várias abas, cada aba é identificada e classificada separadamente. Registros que já existem na safra são ignorados — reenviar o mesmo arquivo não duplica nada."
        icone={<FileUp className="size-4" />}
      >
        <div className="pt-1">
          <AssistenteImportacao
            modulo="producao"
            safras={safras}
            safraInicial={safraId}
            arquivoInicial={arquivoPendente}
            onConcluido={() => {
              mutarSafras();
              mutate();
            }}
          />
        </div>
      </Superficie>

      <Superficie
        titulo="Safras já carregadas"
        subtitulo="Clique numa safra para abrir a visão geral dela"
        icone={<Database className="size-4" />}
        className="overflow-hidden"
        indice={1}
      >
        <div className="rolagem-x -mx-4 -mb-3.5 border-t border-[var(--sup-linha)]">
          <table
            style={{ width: "100%", minWidth: 640, fontSize: 12.5, borderCollapse: "collapse" }}
          >
            <thead>
              <tr style={{ background: "var(--surface-sunk)" }}>
                <th style={{ ...th, padding: "10px 16px" }}>Safra</th>
                <th style={th}>Situação</th>
                <th style={{ ...th, textAlign: "right" }}>Glebas</th>
                <th style={{ ...th, textAlign: "right" }}>Hectares</th>
                <th style={{ ...th, textAlign: "right" }}>Custo</th>
                <th style={{ ...th, textAlign: "right", padding: "10px 16px" }}>Colhido (kg)</th>
              </tr>
            </thead>
            <tbody>
              {safras.map((s, i) => {
                const sl = STATUS_SELO[s.status] ?? SELO_PADRAO;
                const atual = s.id === safraId;
                return (
                  <motion.tr
                    key={s.id}
                    className="tab-linha"
                    style={{
                      ...linhaStyle,
                      cursor: "pointer",
                      background: atual ? "rgba(61,122,79,.06)" : undefined,
                    }}
                    onClick={() => irPara("geral", s.id)}
                    initial={i < 30 ? { opacity: 0 } : false}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.3, delay: Math.min(i, 30) * 0.02 }}
                  >
                    <td style={{ padding: "11px 16px", fontWeight: 700 }}>
                      {s.codigo}
                      {atual && (
                        <span className="ml-2 texto-micro font-semibold text-accent-ink">
                          aberta
                        </span>
                      )}
                    </td>
                    <td style={{ padding: "11px 10px" }}>
                      <Selo tom={sl.tom}>{sl.label}</Selo>
                    </td>
                    <td style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}>
                      {s.glebas}
                    </td>
                    <td style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}>
                      {fmt(s.area_ha)}
                    </td>
                    <td style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}>
                      {fmt(s.custo_total)}
                    </td>
                    <td style={{ padding: "11px 16px", textAlign: "right", fontFamily: mono }}>
                      {num(s.kg_colhidos) > 0 ? fmt(s.kg_colhidos, 0) : "—"}
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Superficie>
    </>
  );
}
