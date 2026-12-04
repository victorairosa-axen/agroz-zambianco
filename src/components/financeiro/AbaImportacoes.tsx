import { AssistenteImportacao } from "@/components/importacao/AssistenteImportacao";
import { TitulosImportados } from "@/components/importacao/TitulosImportados";
import { ANO_REF, C, cardStyle, h2Style, mono, seloStyle, subStyle } from "./comum";
import type { Financeiro } from "./useFinanceiro";

export function AbaImportacoes({ fin }: { fin: Financeiro }) {
  const { D, mutate, setVersaoTitulos, versaoTitulos } = fin;
  return (
    <div className="grid-resp-2" style={{ "--colunas": "minmax(0,1fr)" } as React.CSSProperties}>
      <div style={{ ...cardStyle, padding: 20, overflow: "visible" }}>
        <h2 style={h2Style}>Importar arquivo</h2>
        <p style={{ ...subStyle, marginBottom: 16 }}>
          Extrato bancário (XLSX, CSV, OFX), previsão de contas a pagar, títulos a pagar/receber e
          quadro CAPAL consolidado (várias matrículas no mesmo arquivo) — o assistente identifica o
          conteúdo, valida e só grava após a sua confirmação
        </p>
        <AssistenteImportacao
          modulo="financeiro"
          contas={D.contas_bancarias ?? []}
          anoInicial={D.ano ?? ANO_REF}
          onConcluido={() => {
            mutate();
            setVersaoTitulos((v) => v + 1);
          }}
        />
        <h2 style={{ ...h2Style, marginTop: 24 }}>Títulos importados</h2>
        <TitulosImportados versao={versaoTitulos} />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ ...cardStyle, padding: 20, overflow: "visible" }}>
          <h2 style={h2Style}>Regras de classificação</h2>
          <p style={{ ...subStyle, marginBottom: 14 }}>
            Aplicadas automaticamente na importação, na ordem
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {(D.regras ?? []).map((r) => (
              <div
                key={r.contem}
                style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12 }}
              >
                <span
                  style={{
                    fontFamily: mono,
                    fontSize: 11,
                    padding: "3px 7px",
                    borderRadius: 6,
                    background: "#F0ECE5",
                    color: "#3A342F",
                  }}
                >
                  contém “{r.contem}”
                </span>
                <span style={{ color: "#B5ADA4" }}>→</span>
                <span style={{ fontWeight: 600, color: C.verde }}>{r.categoria}</span>
                <span
                  style={{
                    marginLeft: "auto",
                    fontFamily: mono,
                    fontSize: 11,
                    color: C.cinza,
                  }}
                >
                  {r.acertos ?? 0} linhas
                </span>
              </div>
            ))}
          </div>
        </div>
        <div style={cardStyle}>
          <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.bordaSuave}` }}>
            <h2 style={{ ...h2Style, margin: 0 }}>Histórico de importações</h2>
          </div>
          <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
            <tbody>
              {(D.importacoes ?? []).map((i) => {
                const falhou = i.status === "falhou";
                const revisar =
                  falhou || i.erros > 0 || i.importados + (i.duplicados ?? 0) < i.total_registros;
                return (
                  <tr key={i.id} style={{ borderTop: "1px solid #F4F1EB" }}>
                    <td style={{ padding: "11px 20px" }}>
                      <div style={{ fontWeight: 600 }}>{i.arquivo_nome ?? "—"}</div>
                      <div style={{ fontSize: 11, color: C.cinza }}>
                        {new Date(i.created_at).toLocaleString("pt-BR")}
                        {i.modulo
                          ? ` · ${i.modulo === "producao" ? "Produção" : "Financeiro"}`
                          : ""}
                        {i.destino ? ` → ${i.destino}` : ""}
                        {i.matricula ? ` · matrícula ${i.matricula}` : ""}
                        {` · ${i.usuario ?? "usuário não identificado"}`}
                      </div>
                    </td>
                    <td
                      style={{
                        padding: "11px 10px",
                        textAlign: "right",
                        fontFamily: mono,
                        color: C.cinzaEscuro,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {i.importados}/{i.total_registros} importadas
                      {i.duplicados ? ` · ${i.duplicados} dup.` : ""}
                      {i.erros ? ` · ${i.erros} rej.` : ""}
                    </td>
                    <td style={{ padding: "11px 20px", textAlign: "right" }}>
                      <span
                        style={
                          revisar ? seloStyle("#FCEFD6", "#A9741F") : seloStyle("#EDF3ED", C.verde)
                        }
                      >
                        {falhou ? "Falhou" : revisar ? "Revisar" : "Concluído"}
                      </span>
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
