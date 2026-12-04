import { AssistenteImportacao } from "@/components/importacao/AssistenteImportacao";
import { C, mono } from "@/components/producao/grade";
import {
  SELO_PADRAO,
  STATUS_SELO,
  cardStyle,
  fmt,
  h2Style,
  num,
  seloStyle,
  subStyle,
  th,
} from "./comum";
import type { Producao } from "./useProducao";

export function AbaImportacoes({ fin }: { fin: Producao }) {
  const { arquivoPendente, irPara, mutarSafras, mutate, safraId, safras } = fin;
  return (
    <div style={{ ...cardStyle, padding: "26px 24px" }}>
      <h2 style={h2Style}>Importar planilha de safra</h2>
      <p style={{ ...subStyle, marginBottom: 18, lineHeight: 1.8 }}>
        Envie um CSV ou XLSX com glebas (RESUMO), aplicações de insumos, colheita ou frete. Em
        planilhas com várias abas, cada aba é identificada e classificada separadamente. Registros
        que já existem na safra são ignorados — reenviar o mesmo arquivo não duplica nada.
      </p>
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

      <div style={{ marginTop: 24 }}>
        <h2 style={h2Style}>Safras já carregadas</h2>
        <div style={{ overflowX: "auto", marginTop: 10 }}>
          <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: C.campo }}>
                <th style={th}>Safra</th>
                <th style={th}>Situação</th>
                <th style={{ ...th, textAlign: "right" }}>Glebas</th>
                <th style={{ ...th, textAlign: "right" }}>Hectares</th>
                <th style={{ ...th, textAlign: "right" }}>Custo</th>
                <th style={{ ...th, textAlign: "right" }}>Colhido (kg)</th>
              </tr>
            </thead>
            <tbody>
              {safras.map((s) => {
                const sl = STATUS_SELO[s.status] ?? SELO_PADRAO;
                return (
                  <tr
                    key={s.id}
                    style={{ borderTop: "1px solid #F1EDE6", cursor: "pointer" }}
                    onClick={() => irPara("geral", s.id)}
                  >
                    <td style={{ padding: "11px 10px", fontWeight: 700 }}>{s.codigo}</td>
                    <td style={{ padding: "11px 10px" }}>
                      <span style={seloStyle(sl.bg, sl.cor)}>{sl.label}</span>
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
                    <td style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}>
                      {num(s.kg_colhidos) > 0 ? fmt(s.kg_colhidos, 0) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
