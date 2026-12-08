import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SWRConfig } from "swr";
import { DashboardPage } from "../../routes/dashboard";
import { chaveResumoDashboard, filtroPeriodoInicial } from "@/components/dashboard/filtroPeriodo";
import { TitulosReais } from "@/components/financeiro/TitulosReais";
import { dataBr } from "@/components/shared/periodo";

describe("telas de dados reais com respostas simuladas", () => {
  it("renderiza indicadores do Dashboard e custos por safra/gleba com fixture fictícia", () => {
    const { aplicado } = filtroPeriodoInicial();
    const chave = chaveResumoDashboard(aplicado);
    const html = renderToString(
      createElement(
        SWRConfig,
        {
          value: {
            provider: () => new Map(),
            fallback: {
              [chave]: {
                periodo: aplicado,
                movimentacao: {
                  recebido: 1234,
                  pago: 567,
                  quantidade_entradas: 2,
                  quantidade_saidas: 1,
                },
                titulos_vencer_30_dias: {
                  pagar: 900,
                  receber: 300,
                  quantidade_pagar: 1,
                  quantidade_receber: 1,
                },
                custo_por_safra: [
                  {
                    codigo: "SAFRA FICTÍCIA",
                    cultura: "SOJA",
                    status: "em_andamento",
                    custo: 700,
                    glebas: 1,
                  },
                ],
                custo_por_gleba: [
                  {
                    safra: "SAFRA FICTÍCIA",
                    codigo: "G-01",
                    imovel: "IMÓVEL FICTÍCIO",
                    custo: 700,
                  },
                ],
                vencimentos_aplicacoes: [{ data: aplicado.fim, valor: 700 }],
              },
            },
          },
        },
        createElement(DashboardPage),
      ),
    );
    // filtro único: começa em "Ano" e mostra o período aplicado por extenso
    expect(html).toContain(`${dataBr(aplicado.inicio)} a ${dataBr(aplicado.fim)}`);
    expect(html).toContain("Aplicar");
    expect(html).toContain("Pago no período");
    expect(html).toContain("Recebido no período");
    expect(html).toContain("SAFRA FICTÍCIA");
    expect(html).toContain("IMÓVEL FICTÍCIO");
  });

  it("mostra os títulos reais e os totais recebidos por fixture fictícia", () => {
    const html = renderToString(
      createElement(
        SWRConfig,
        {
          value: {
            provider: () => new Map(),
            fallback: {
              "/financeiro/titulos?tipo=receber&visao=pendentes": [
                {
                  id: "fixture-1",
                  contraparte: "PAGADOR FICTÍCIO",
                  descricao: "Título de teste",
                  documento: null,
                  data_vencimento: "2026-12-15",
                  valor_titulo: 500,
                  valor_pago: 200,
                  valor_pendente: 300,
                  situacao: "parcial",
                },
              ],
            },
          },
        },
        createElement(TitulosReais, { tipo: "receber" }),
      ),
    );
    expect(html).toContain("Títulos reais");
    expect(html).toContain("a receber");
    expect(html).toContain("PAGADOR FICTÍCIO");
    expect(html).toContain("R$ 300,00");
  });
});
