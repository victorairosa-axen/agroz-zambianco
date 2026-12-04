import { useMemo } from "react";
import { motion } from "motion/react";
import { Gauge, Truck } from "lucide-react";
import { AjudaGrade, Coluna, Grade, mono } from "@/components/producao/grade";
import { Legenda, MedidorFaixa, Selo, Superficie } from "@/visual";
import { Romaneio, SACA_KG, compact, fmt, linhaStyle, num, th } from "./comum";
import type { Producao } from "./useProducao";

const umida = (r: Romaneio) => num(r.umidade) > 14;
const thFixo: React.CSSProperties = {
  ...th,
  background: "var(--surface-sunk)",
  borderBottom: "1px solid var(--border)",
};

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

  // só visual: umidade acima de 14% fica âmbar na célula e na linha
  const colunas = useMemo<Coluna<Romaneio>[]>(
    () =>
      colColheita.map((c) =>
        c.chave === "umidade" ? { ...c, tom: (r) => (umida(r) ? "warn" : undefined) } : c,
      ),
    [colColheita],
  );
  const umidos = colheitaFiltrada.filter(umida).length;

  const colhidas = D.produtividade.filter((p) => num(p.kg_colhidos) > 0);
  const scHa = (kgHa: number) => kgHa / SACA_KG;
  // folga de 10% para a maior gleba não encostar no fim e o marcador da média aparecer
  const maxScHa = Math.max(1, ...colhidas.map((p) => scHa(num(p.kg_por_ha)))) * 1.1;
  const mediaScHa = scHa(num(D.safra.kg_por_ha));

  return (
    <>
      <Superficie
        titulo="Romaneios da colheita"
        subtitulo="Uma linha por viagem, como na aba COLHEITA da planilha. Informe a gleba e o imóvel e o cultivar vêm dela."
        icone={<Truck className="size-4" />}
        acoes={
          <>
            {umidos > 0 && (
              <Selo tom="warn" title="Romaneios com umidade acima de 14%">
                {umidos} úmidos
              </Selo>
            )}
            <span className="font-display texto-pequeno tabular text-ink-3">
              {colheitaFiltrada.length} romaneios ·{" "}
              {compact(colheitaFiltrada.reduce((a, r) => a + num(r.peso_liquido), 0))} kg
            </span>
          </>
        }
        className="overflow-hidden"
      >
        <div className="-mx-4 -mb-3.5 border-t border-[var(--sup-linha)]">
          <Grade<Romaneio>
            colunas={colunas}
            linhas={colheitaFiltrada}
            chaveLinha={(r) => r.id}
            obrigatorios={["data"]}
            alturaMax={600}
            situacao={(r) =>
              umida(r)
                ? { tom: "warn", dica: `Umidade de ${fmt(r.umidade, 1)}%, acima de 14%` }
                : undefined
            }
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
      </Superficie>

      <Superficie
        titulo="Produtividade por gleba"
        subtitulo="Peso líquido dos romaneios dividido pela área plantada — atualiza a cada lançamento"
        icone={<Gauge className="size-4" />}
        acoes={
          colhidas.length > 0 ? (
            <Legenda
              itens={[
                { rotulo: "sc/ha da gleba", cor: "var(--accent)" },
                { rotulo: "média da safra", cor: "var(--ink)" },
              ]}
            />
          ) : undefined
        }
        className="overflow-hidden"
        indice={1}
      >
        <div className="-mx-4 -mb-3.5 border-t border-[var(--sup-linha)]">
          <div style={{ overflowX: "auto", maxHeight: 420 }}>
            <table
              style={{ width: "100%", minWidth: 760, fontSize: 12.5, borderCollapse: "collapse" }}
            >
              <thead>
                <tr style={{ position: "sticky", top: 0, zIndex: 2 }}>
                  <th style={{ ...thFixo, padding: "10px 16px" }}>Gleba</th>
                  <th style={thFixo}>Imóvel / talhão</th>
                  <th style={thFixo}>Cultivar</th>
                  <th style={{ ...thFixo, textAlign: "right" }}>Área (ha)</th>
                  <th style={{ ...thFixo, textAlign: "right" }}>Viagens</th>
                  <th style={{ ...thFixo, textAlign: "right" }}>Colhido (kg)</th>
                  <th style={{ ...thFixo, textAlign: "right" }}>kg/ha</th>
                  <th style={{ ...thFixo, width: "20%", minWidth: 130 }}>sc/ha × média</th>
                  <th style={{ ...thFixo, textAlign: "right", padding: "10px 16px" }}>sc/alq</th>
                </tr>
              </thead>
              <tbody>
                {colhidas.map((p, i) => {
                  const sc = scHa(num(p.kg_por_ha));
                  const abaixo = mediaScHa > 0 && sc < mediaScHa * 0.9;
                  return (
                    <motion.tr
                      key={p.gleba_id}
                      className="tab-linha"
                      style={linhaStyle}
                      initial={i < 30 ? { opacity: 0 } : false}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.3, delay: Math.min(i, 30) * 0.02 }}
                    >
                      <td
                        style={{
                          padding: "11px 16px",
                          fontFamily: mono,
                          fontWeight: 700,
                        }}
                      >
                        {p.codigo}
                      </td>
                      <td style={{ padding: "11px 10px" }}>
                        {p.imovel}
                        <br />
                        <span style={{ fontSize: 11, color: "var(--ink-3)" }}>
                          {p.talhao ?? "—"}
                        </span>
                      </td>
                      <td style={{ padding: "11px 10px", fontSize: 11.5, color: "var(--ink-2)" }}>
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
                          color: "var(--ink-3)",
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
                      <td style={{ padding: "11px 10px" }}>
                        <div className="flex items-center gap-2">
                          <div className="min-w-[60px] flex-1">
                            <MedidorFaixa
                              altura={8}
                              segmentos={[
                                {
                                  chave: "sc",
                                  rotulo: "sc/ha",
                                  valor: (sc / maxScHa) * 100,
                                  cor: abaixo ? "var(--warn)" : "var(--accent)",
                                },
                              ]}
                              marcador={
                                mediaScHa > 0
                                  ? {
                                      valor: (mediaScHa / maxScHa) * 100,
                                      cor: "var(--ink)",
                                      rotulo: "média da safra",
                                    }
                                  : undefined
                              }
                              rotulo={`${p.codigo}: ${fmt(sc, 1)} sc/ha; média da safra ${fmt(mediaScHa, 1)} sc/ha`}
                            />
                          </div>
                          <span
                            className={`w-[38px] shrink-0 text-right font-semibold ${abaixo ? "text-warn" : "text-ink"}`}
                            style={{ fontFamily: mono }}
                          >
                            {fmt(sc, 1)}
                          </span>
                        </div>
                      </td>
                      <td
                        style={{
                          padding: "11px 16px",
                          textAlign: "right",
                          fontFamily: mono,
                          fontWeight: 600,
                          color: "var(--accent-ink)",
                        }}
                      >
                        {fmt(p.sacas_por_alqueire, 1)}
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
            {D.produtividade.every((p) => num(p.kg_colhidos) === 0) && (
              <div className="vazio texto-pequeno text-ink-3">
                Ainda sem romaneios amarrados a uma gleba.
              </div>
            )}
          </div>
        </div>
      </Superficie>
    </>
  );
}
