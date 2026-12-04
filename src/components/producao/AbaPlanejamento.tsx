import { AjudaGrade, C, Coluna, Grade, mono } from "@/components/producao/grade";
import { Gleba, cardStyle, h2Style, num, subStyle } from "./comum";
import type { Producao } from "./useProducao";

export function AbaPlanejamento({ fin }: { fin: Producao }) {
  const {
    D,
    colGlebas,
    colarBloco,
    criarLinha,
    excluirLinha,
    glebasFiltradas,
    gravarCelula,
    safraId,
  } = fin;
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
          <h2 style={{ ...h2Style, margin: 0 }}>Glebas da safra {D.safra.codigo}</h2>
          <p style={subStyle}>
            Uma linha por gleba, como no RESUMO da planilha. Custo/ha e custo total são calculados a
            partir das aplicações lançadas.
          </p>
        </div>
        <span style={{ fontSize: 11, color: C.cinza, fontFamily: mono }}>
          {glebasFiltradas.length} de {D.glebas.length} glebas
        </span>
      </div>
      <Grade<Gleba>
        colunas={colGlebas}
        linhas={glebasFiltradas}
        chaveLinha={(g) => g.id}
        obrigatorios={["codigo", "imovel"]}
        alturaMax={620}
        corLinha={(g) => (Math.abs(num(g.divergencia_planilha)) > 1 ? "#FDFAF3" : undefined)}
        aoEditar={(g, chave, texto) => gravarCelula(`/producao/glebas/${g.id}`, chave, texto)}
        aoCriar={(valores) =>
          criarLinha("/producao/glebas", { producao_safra_id: safraId }, valores)
        }
        aoExcluir={(g) =>
          excluirLinha(
            `/producao/glebas/${g.id}`,
            `a gleba ${g.codigo} e suas ${g.qtd_aplicacoes} aplicações`,
          )
        }
        aoColar={(matriz, coluna) =>
          colarBloco(
            matriz,
            coluna,
            colGlebas as unknown as Coluna<never>[],
            "/producao/glebas/lote",
            { producao_safra_id: safraId },
          )
        }
        vazio="Nenhuma gleba nesta safra. Digite na última linha ou cole o bloco do RESUMO."
      />
      <AjudaGrade extra="Mudar a área recalcula o custo das aplicações da gleba" />
    </div>
  );
}
