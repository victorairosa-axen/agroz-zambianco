import { AjudaGrade, C, Coluna, Grade, mono } from "@/components/producao/grade";
import { Aplicacao, cardStyle, compact, fmt, h2Style, num, subStyle, th } from "./comum";
import type { Producao } from "./useProducao";

export function AbaOrcamentoPreparo({ fin }: { fin: Producao }) {
  const {
    D,
    aplicacoesGleba,
    colAplicacoes,
    colarBloco,
    criarLinha,
    custoTotal,
    excluirLinha,
    glebaAtual,
    glebasFiltradas,
    gravarCelula,
    setGlebaSel,
  } = fin;
  return (
    <div className="grid-resp-lateral">
      <div style={{ ...cardStyle, maxHeight: 700, overflow: "auto" }}>
        <div
          style={{
            padding: "14px 16px",
            borderBottom: `1px solid ${C.bordaSuave}`,
            position: "sticky",
            top: 0,
            background: "#fff",
            zIndex: 2,
          }}
        >
          <h2 style={{ ...h2Style, margin: 0 }}>Glebas</h2>
          <p style={subStyle}>Escolha a gleba para lançar o receituário</p>
        </div>
        {glebasFiltradas.map((g) => {
          const ativa = g.id === glebaAtual?.id;
          return (
            <button
              key={g.id}
              onClick={() => setGlebaSel(g.id)}
              style={{
                display: "block",
                width: "100%",
                textAlign: "left",
                padding: "11px 16px",
                border: "none",
                borderBottom: "1px solid #F1EDE6",
                cursor: "pointer",
                background: ativa ? "#F1F5F1" : "#fff",
                boxShadow: ativa ? `inset 3px 0 0 ${C.verde}` : "none",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 8,
                  alignItems: "baseline",
                }}
              >
                <span
                  style={{
                    fontFamily: mono,
                    fontWeight: 700,
                    fontSize: 12.5,
                    color: ativa ? C.verde : C.tinta,
                  }}
                >
                  {g.codigo}
                </span>
                <span style={{ fontFamily: mono, fontSize: 11, color: C.cinza }}>
                  {compact(num(g.custo_total))}
                </span>
              </div>
              <div style={{ fontSize: 11, color: C.cinza, marginTop: 2 }}>
                {g.talhao ?? g.imovel} · {fmt(g.area_ha, 1)} ha · {g.qtd_aplicacoes} itens
              </div>
            </button>
          );
        })}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {glebaAtual && (
          <div style={cardStyle}>
            <div
              style={{
                padding: "16px 20px",
                borderBottom: `1px solid ${C.bordaSuave}`,
                display: "flex",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <div>
                <h2 style={{ ...h2Style, margin: 0 }}>
                  Gleba {glebaAtual.codigo} — {glebaAtual.talhao ?? glebaAtual.imovel}
                </h2>
                <p style={subStyle}>
                  {glebaAtual.imovel} · {fmt(glebaAtual.area_ha)} ha ({fmt(glebaAtual.area_alq)}{" "}
                  alq) ·{" "}
                  {glebaAtual.especie && glebaAtual.especie !== "0"
                    ? glebaAtual.especie
                    : "sem cultura"}{" "}
                  {glebaAtual.cultivar && glebaAtual.cultivar !== "0"
                    ? `· ${glebaAtual.cultivar}`
                    : ""}
                </p>
              </div>
              <div style={{ display: "flex", gap: 22, flexWrap: "wrap" }}>
                {[
                  ["Custo/ha", `R$ ${fmt(glebaAtual.custo_ha)}`],
                  ["Custo/alq", `R$ ${fmt(glebaAtual.custo_alq)}`],
                  ["Custo total", `R$ ${fmt(glebaAtual.custo_total)}`],
                  ["Passadas", String(glebaAtual.passadas)],
                ].map(([rot, val]) => (
                  <div key={rot}>
                    <div
                      style={{
                        fontSize: 9,
                        letterSpacing: "0.14em",
                        textTransform: "uppercase",
                        color: C.cinza,
                        fontWeight: 700,
                      }}
                    >
                      {rot}
                    </div>
                    <div
                      style={{
                        fontFamily: mono,
                        fontSize: 14,
                        fontWeight: 600,
                        marginTop: 3,
                      }}
                    >
                      {val}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <Grade<Aplicacao>
              colunas={colAplicacoes}
              linhas={aplicacoesGleba}
              chaveLinha={(a) => a.id}
              obrigatorios={["nome_comercial"]}
              alturaMax={520}
              aoEditar={(a, chave, texto) =>
                gravarCelula(`/producao/aplicacoes/${a.id}`, chave, texto)
              }
              aoCriar={(valores) =>
                criarLinha("/producao/aplicacoes", { gleba_id: glebaAtual.id }, valores)
              }
              aoExcluir={(a) =>
                excluirLinha(
                  `/producao/aplicacoes/${a.id}`,
                  `o lançamento de ${a.nome_comercial ?? "insumo"}`,
                )
              }
              aoColar={(matriz, coluna) =>
                colarBloco(
                  matriz,
                  coluna,
                  colAplicacoes as unknown as Coluna<never>[],
                  "/producao/aplicacoes/lote",
                  { gleba_id: glebaAtual.id },
                )
              }
              vazio="Nenhum insumo nesta gleba. Digite na última linha ou cole o bloco da planilha."
            />
            <AjudaGrade extra="Preço/ha e Total saem de preço × dose × área — não se digita" />
          </div>
        )}

        <div style={cardStyle}>
          <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.bordaSuave}` }}>
            <h2 style={{ ...h2Style, margin: 0 }}>Compromisso por fornecedor — safra inteira</h2>
            <p style={subStyle}>O que a safra deve a cada empresa, somando todas as glebas</p>
          </div>
          <div className="rolagem-x" style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: C.campo }}>
                  <th style={{ ...th, padding: "10px 20px" }}>Fornecedor</th>
                  <th style={{ ...th, textAlign: "right" }}>Itens</th>
                  <th style={{ ...th, textAlign: "right" }}>Valor</th>
                  <th style={{ ...th, textAlign: "right", padding: "10px 20px" }}>Participação</th>
                </tr>
              </thead>
              <tbody>
                {D.por_fornecedor.map((f) => (
                  <tr key={f.empresa} style={{ borderTop: "1px solid #F1EDE6" }}>
                    <td style={{ padding: "11px 20px", fontWeight: 600 }}>{f.empresa}</td>
                    <td
                      style={{
                        padding: "11px 10px",
                        textAlign: "right",
                        fontFamily: mono,
                        color: C.cinzaEscuro,
                      }}
                    >
                      {f.itens}
                    </td>
                    <td style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}>
                      {fmt(f.valor)}
                    </td>
                    <td
                      style={{
                        padding: "11px 20px",
                        textAlign: "right",
                        fontFamily: mono,
                        color: C.cinzaEscuro,
                      }}
                    >
                      {custoTotal > 0 ? `${((f.valor / custoTotal) * 100).toFixed(1)}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
