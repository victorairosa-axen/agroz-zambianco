import { C, mono } from "@/components/producao/grade";
import { cardStyle, compact, fmt, h2Style, paleta, seloStyle, subStyle, th } from "./comum";
import type { Producao } from "./useProducao";

export function AbaVisaoGeral({ fin }: { fin: Producao }) {
  const {
    D,
    areaTotal,
    custoPorHaColhido,
    custoTotal,
    divergentes,
    kgColhidos,
    kpis,
    maxCustoImovel,
    maxInsumo,
    maxPassada,
    porEspecie,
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

      {divergentes.length > 0 && (
        <div
          style={{
            ...cardStyle,
            padding: "14px 18px",
            background: "#FDF8EF",
            borderColor: "#E8DCC4",
            display: "flex",
            gap: 12,
            alignItems: "flex-start",
          }}
        >
          <span style={{ ...seloStyle("#FAF1E3", C.ambar), marginTop: 1 }}>Conferir</span>
          <div style={{ fontSize: 12.5, color: C.cinzaEscuro, lineHeight: 1.7 }}>
            <b>{divergentes.length} gleba(s)</b> têm custo diferente do consolidado da planilha de
            origem. O sistema soma as aplicações lançadas; o RESUMO da planilha pode estar com
            fórmula desatualizada. Confira em <b>Planejamento</b>, coluna <i>Planilha</i>.
          </div>
        </div>
      )}

      <div
        className="grid-resp-2"
        style={{ "--colunas": "minmax(0,1.55fr) minmax(0,1fr)" } as React.CSSProperties}
      >
        <div style={{ ...cardStyle, padding: "18px 20px" }}>
          <h2 style={h2Style}>Custo por imóvel</h2>
          <p style={{ ...subStyle, marginBottom: 16 }}>
            {D.safra.codigo} · R$ {fmt(custoTotal)} em {fmt(areaTotal)} ha
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
            {D.por_imovel.map((im, i) => (
              <div key={im.imovel} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "baseline",
                    gap: 10,
                  }}
                >
                  <span style={{ fontSize: 11.5, fontWeight: 500, color: "#3A342F" }}>
                    {im.imovel}{" "}
                    <span style={{ color: C.cinza }}>
                      · {im.glebas} glebas · {fmt(im.area_ha)} ha
                    </span>
                  </span>
                  <span style={{ fontFamily: mono, fontSize: 11.5, color: C.cinzaEscuro }}>
                    R$ {fmt(im.custo_total)}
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
                      width: `${((im.custo_total / maxCustoImovel) * 100).toFixed(1)}%`,
                      background: paleta[i % paleta.length],
                      borderRadius: 99,
                    }}
                  />
                </div>
              </div>
            ))}
            {D.por_imovel.length === 0 && (
              <div style={{ color: C.cinza, fontSize: 12 }}>Sem glebas cadastradas.</div>
            )}
          </div>
        </div>

        <div style={{ ...cardStyle, padding: "18px 20px" }}>
          <h2 style={h2Style}>Área por cultura</h2>
          <p style={{ ...subStyle, marginBottom: 16 }}>Distribuição do plantio da safra</p>
          <div className="rolagem-x" style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={th}>Cultura</th>
                  <th style={{ ...th, textAlign: "right" }}>Glebas</th>
                  <th style={{ ...th, textAlign: "right" }}>Hectares</th>
                  <th style={{ ...th, textAlign: "right" }}>Custo</th>
                </tr>
              </thead>
              <tbody>
                {porEspecie.map((e) => (
                  <tr key={e.especie} style={{ borderTop: "1px solid #F1EDE6" }}>
                    <td style={{ padding: "9px 10px", fontWeight: 600 }}>{e.especie}</td>
                    <td
                      style={{
                        padding: "9px 10px",
                        textAlign: "right",
                        fontFamily: mono,
                        color: C.cinzaEscuro,
                      }}
                    >
                      {e.glebas}
                    </td>
                    <td style={{ padding: "9px 10px", textAlign: "right", fontFamily: mono }}>
                      {fmt(e.area_ha)}
                    </td>
                    <td style={{ padding: "9px 10px", textAlign: "right", fontFamily: mono }}>
                      {compact(e.custo)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div
        className="grid-resp-2"
        style={{ "--colunas": "minmax(0,1fr) minmax(0,1fr)" } as React.CSSProperties}
      >
        <div style={{ ...cardStyle, padding: "18px 20px" }}>
          <h2 style={h2Style}>Custo por tipo de insumo</h2>
          <p style={{ ...subStyle, marginBottom: 16 }}>Onde o dinheiro da safra foi aplicado</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
            {D.por_insumo.slice(0, 9).map((it, i) => (
              <div
                key={it.ingrediente_ativo}
                style={{ display: "flex", flexDirection: "column", gap: 5 }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "baseline",
                    gap: 10,
                  }}
                >
                  <span
                    style={{ fontSize: 11.5, fontWeight: 500, color: "#3A342F" }}
                    title={it.produtos.join(", ")}
                  >
                    {it.ingrediente_ativo}{" "}
                    <span style={{ color: C.cinza }}>· {it.produtos.length} produtos</span>
                  </span>
                  <span style={{ fontFamily: mono, fontSize: 11.5, color: C.cinzaEscuro }}>
                    R$ {fmt(it.valor)}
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
                      width: `${((it.valor / maxInsumo) * 100).toFixed(1)}%`,
                      background: paleta[i % paleta.length],
                      borderRadius: 99,
                    }}
                  />
                </div>
              </div>
            ))}
            {D.por_insumo.length === 0 && (
              <div style={{ color: C.cinza, fontSize: 12 }}>Nenhum insumo lançado ainda.</div>
            )}
          </div>
        </div>

        <div style={{ ...cardStyle, padding: "18px 20px 14px" }}>
          <h2 style={h2Style}>Custo por passada</h2>
          <p style={{ ...subStyle, marginBottom: 18 }}>
            Plantio (sem número) e cada aplicação no talhão
          </p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: `repeat(${Math.max(1, D.por_passada.length)}, minmax(0,1fr))`,
              gap: 8,
              alignItems: "end",
              height: 180,
            }}
          >
            {D.por_passada.map((p) => (
              <div
                key={p.aplicacao}
                title={`${p.aplicacao === 0 ? "Plantio" : `Aplicação ${p.aplicacao}`} · R$ ${compact(p.valor)} · ${p.itens} itens`}
                style={{
                  background: p.aplicacao === 0 ? C.verdeSuave : C.verde,
                  borderRadius: "4px 4px 0 0",
                  height: `${Math.max(2, (p.valor / maxPassada) * 100)}%`,
                }}
              />
            ))}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: `repeat(${Math.max(1, D.por_passada.length)}, minmax(0,1fr))`,
              gap: 8,
              marginTop: 8,
              borderTop: `1px solid ${C.bordaSuave}`,
              paddingTop: 8,
            }}
          >
            {D.por_passada.map((p) => (
              <div
                key={p.aplicacao}
                style={{
                  textAlign: "center",
                  fontSize: 9,
                  letterSpacing: "0.08em",
                  color: "#9A928A",
                  fontWeight: 600,
                }}
              >
                {p.aplicacao === 0 ? "PL" : p.aplicacao}
              </div>
            ))}
          </div>
          {kgColhidos > 0 && (
            <div
              style={{
                marginTop: 14,
                paddingTop: 12,
                borderTop: `1px solid ${C.bordaSuave}`,
                fontSize: 12,
                color: C.cinzaEscuro,
              }}
            >
              Custo por saca colhida:{" "}
              <b style={{ fontFamily: mono, color: C.tinta }}>R$ {fmt(custoPorHaColhido)}</b>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
