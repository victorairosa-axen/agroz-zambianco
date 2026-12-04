import { AjudaGrade, C, Coluna, Grade, mono } from "@/components/producao/grade";
import { Romaneio, cardStyle, compact, fmt, h2Style, num, subStyle, th } from "./comum";
import type { Producao } from "./useProducao";

export function AbaColeta({ fin }: { fin: Producao }) {
  const {
    D,
    colColheita,
    colarBloco,
    colheitaFiltrada,
    criarLinha,
    excluirLinha,
    gravarCelula,
    safraId,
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
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div>
            <h2 style={{ ...h2Style, margin: 0 }}>Romaneios da colheita</h2>
            <p style={subStyle}>
              Uma linha por viagem, como na aba COLHEITA da planilha. Informe a gleba e o imóvel e o
              cultivar vêm dela.
            </p>
          </div>
          <span style={{ fontSize: 11, color: C.cinza, fontFamily: mono }}>
            {colheitaFiltrada.length} romaneios ·{" "}
            {compact(colheitaFiltrada.reduce((a, r) => a + num(r.peso_liquido), 0))} kg
          </span>
        </div>
        <Grade<Romaneio>
          colunas={colColheita}
          linhas={colheitaFiltrada}
          chaveLinha={(r) => r.id}
          obrigatorios={["data"]}
          alturaMax={600}
          corLinha={(r) => (num(r.umidade) > 14 ? "#FDFAF3" : undefined)}
          aoEditar={(r, chave, texto) => gravarCelula(`/producao/colheita/${r.id}`, chave, texto)}
          aoCriar={(valores) =>
            criarLinha(
              "/producao/colheita",
              { producao_safra_id: safraId, cultura: D.safra.cultura_principal },
              valores,
            )
          }
          aoExcluir={(r) =>
            excluirLinha(
              `/producao/colheita/${r.id}`,
              `o romaneio ${r.romaneio ?? r.viagem ?? ""}`.trim(),
            )
          }
          aoColar={(matriz, coluna) =>
            colarBloco(
              matriz,
              coluna,
              colColheita as unknown as Coluna<never>[],
              "/producao/colheita/lote",
              { producao_safra_id: safraId, cultura: D.safra.cultura_principal },
            )
          }
          vazio="Nenhum romaneio nesta safra. Digite na última linha ou cole o bloco da planilha."
        />
        <AjudaGrade extra="Umidade acima de 14% fica destacada" />
      </div>

      <div style={cardStyle}>
        <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.bordaSuave}` }}>
          <h2 style={{ ...h2Style, margin: 0 }}>Produtividade por gleba</h2>
          <p style={subStyle}>
            Peso líquido dos romaneios dividido pela área plantada — atualiza a cada lançamento
          </p>
        </div>
        <div style={{ overflowX: "auto", maxHeight: 420 }}>
          <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: C.campo, position: "sticky", top: 0, zIndex: 2 }}>
                <th
                  style={{
                    ...th,
                    padding: "10px 20px",
                    borderBottom: `1px solid ${C.borda}`,
                  }}
                >
                  Gleba
                </th>
                <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>Imóvel / talhão</th>
                <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>Cultivar</th>
                <th style={{ ...th, textAlign: "right", borderBottom: `1px solid ${C.borda}` }}>
                  Área (ha)
                </th>
                <th style={{ ...th, textAlign: "right", borderBottom: `1px solid ${C.borda}` }}>
                  Viagens
                </th>
                <th style={{ ...th, textAlign: "right", borderBottom: `1px solid ${C.borda}` }}>
                  Colhido (kg)
                </th>
                <th style={{ ...th, textAlign: "right", borderBottom: `1px solid ${C.borda}` }}>
                  kg/ha
                </th>
                <th
                  style={{
                    ...th,
                    textAlign: "right",
                    padding: "10px 20px",
                    borderBottom: `1px solid ${C.borda}`,
                  }}
                >
                  sc/alq
                </th>
              </tr>
            </thead>
            <tbody>
              {D.produtividade
                .filter((p) => num(p.kg_colhidos) > 0)
                .map((p) => (
                  <tr key={p.gleba_id} style={{ borderTop: "1px solid #F1EDE6" }}>
                    <td style={{ padding: "11px 20px", fontFamily: mono, fontWeight: 700 }}>
                      {p.codigo}
                    </td>
                    <td style={{ padding: "11px 10px" }}>
                      {p.imovel}
                      <br />
                      <span style={{ fontSize: 11, color: C.cinza }}>{p.talhao ?? "—"}</span>
                    </td>
                    <td style={{ padding: "11px 10px", fontSize: 11.5, color: C.cinzaEscuro }}>
                      {p.cultivar ?? "—"}
                    </td>
                    <td style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}>
                      {fmt(p.area_ha)}
                    </td>
                    <td
                      style={{
                        padding: "11px 10px",
                        textAlign: "right",
                        fontFamily: mono,
                        color: C.cinzaEscuro,
                      }}
                    >
                      {p.viagens}
                    </td>
                    <td style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}>
                      {fmt(p.kg_colhidos, 0)}
                    </td>
                    <td
                      style={{
                        padding: "11px 10px",
                        textAlign: "right",
                        fontFamily: mono,
                        fontWeight: 600,
                      }}
                    >
                      {fmt(p.kg_por_ha, 0)}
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
                      {fmt(p.sacas_por_alqueire, 1)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {D.produtividade.every((p) => num(p.kg_colhidos) === 0) && (
            <div style={{ padding: 26, textAlign: "center", color: C.cinza, fontSize: 12.5 }}>
              Ainda sem romaneios amarrados a uma gleba.
            </div>
          )}
        </div>
      </div>
    </>
  );
}
