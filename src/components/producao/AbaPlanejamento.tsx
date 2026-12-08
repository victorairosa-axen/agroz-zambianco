import { useMemo } from "react";
import { Layers } from "lucide-react";
import { AjudaGrade, Coluna, Grade } from "@/components/producao/grade";
import { Selo, Superficie } from "@/visual";
import { Gleba, fmt, num } from "./comum";
import type { Producao } from "./useProducao";

const diverge = (g: Gleba) => Math.abs(num(g.divergencia_planilha)) > 1;

export function AbaPlanejamento({ fin }: { fin: Producao }) {
  const {
    D,
    colGlebas,
    colarBloco,
    criarLinha,
    divergentes,
    excluirLinha,
    filtroProdutor,
    glebasFiltradas,
    gravarCelula,
    produtores,
    safraId,
  } = fin;

  // gleba nova criada com o filtro de um produtor já nasce dele (senão some da tela)
  const base = {
    producao_safra_id: safraId,
    ...(produtores.some((p) => p.id === filtroProdutor) ? { produtor_id: filtroProdutor } : {}),
  };

  // só visual: a coluna Planilha fica âmbar quando diverge das aplicações lançadas
  const colunas = useMemo<Coluna<Gleba>[]>(
    () =>
      colGlebas.map((c) =>
        c.chave === "planilha" ? { ...c, tom: (g) => (diverge(g) ? "warn" : undefined) } : c,
      ),
    [colGlebas],
  );

  return (
    <Superficie
      titulo={`Glebas da safra ${D.safra.codigo}`}
      subtitulo="Uma linha por gleba, como no RESUMO da planilha. Custo/ha e custo total são calculados a partir das aplicações lançadas."
      icone={<Layers className="size-4" />}
      acoes={
        <>
          {divergentes.length > 0 && (
            <Selo tom="warn" title="Glebas com custo diferente do RESUMO da planilha">
              {divergentes.length} a conferir
            </Selo>
          )}
          <span className="font-display texto-pequeno tabular text-ink-3">
            {glebasFiltradas.length} de {D.glebas.length} glebas
          </span>
        </>
      }
      className="overflow-hidden"
    >
      <div className="-mx-4 -mb-3.5 border-t border-[var(--sup-linha)]">
        <Grade<Gleba>
          colunas={colunas}
          linhas={glebasFiltradas}
          chaveLinha={(g) => g.id}
          obrigatorios={["codigo", "imovel"]}
          alturaMax={620}
          situacao={(g) =>
            diverge(g)
              ? {
                  tom: "warn",
                  dica: `Diferença de R$ ${fmt(g.divergencia_planilha)} para o RESUMO da planilha`,
                }
              : undefined
          }
          aoEditar={(g, chave, texto) => gravarCelula(`/producao/glebas/${g.id}`, chave, texto)}
          aoCriar={(valores) => criarLinha("/producao/glebas", base, valores)}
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
              base,
            )
          }
          vazio="Nenhuma gleba nesta safra. Digite na última linha ou cole o bloco do RESUMO."
        />
        <AjudaGrade extra="Mudar a área recalcula o custo das aplicações da gleba" />
      </div>
    </Superficie>
  );
}
