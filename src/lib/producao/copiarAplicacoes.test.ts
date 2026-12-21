import { describe, expect, it } from "vitest";
import {
  CAMPOS_COPIADOS,
  alternar,
  alternarTodas,
  aplicacoesDaGleba,
  glebasDeOrigem,
  linhasParaCopiar,
  rotuloCopiar,
  somaNoDestino,
  totalNoDestino,
  type AplicacaoOrigem,
} from "./copiarAplicacoes";
import { ultimosVencimentos } from "./vencimentos";

// dados de exemplo: produtos e glebas ilustrativos, não são lançamentos reais
const origem: AplicacaoOrigem[] = [
  {
    id: "a1",
    gleba_id: "g1",
    aplicacao: 1,
    ingrediente_ativo: "GLIFOSATO",
    nome_comercial: "GLIFOX 480",
    preco: "31.5",
    unidade_medida: "L",
    dose_ha: 3,
    empresa: "AGRO EXEMPLO",
    data_aplicacao: "2026-10-01",
    vencimento: "2027-03-30",
  },
  {
    id: "a2",
    gleba_id: "g1",
    aplicacao: 2,
    ingrediente_ativo: null,
    nome_comercial: "  INSETEX  ",
    preco: 112.4,
    unidade_medida: "L",
    dose_ha: "0.3",
    empresa: "",
  },
  {
    id: "b1",
    gleba_id: "g2",
    aplicacao: 1,
    ingrediente_ativo: "UREIA",
    nome_comercial: "UREIA EXEMPLO",
    preco: 3,
    unidade_medida: "KG",
    dose_ha: 200,
    empresa: "DISTRIBUIDORA MODELO",
  },
];

const semHistorico = { ultimos: ultimosVencimentos([]), mesmaSafra: true };

describe("glebasDeOrigem", () => {
  it("tira a gleba de destino e as que não têm aplicação; ordena pelo código", () => {
    const glebas = [
      { id: "g10", codigo: "G-10", qtd_aplicacoes: 4 },
      { id: "g2", codigo: "G-02", qtd_aplicacoes: 6 },
      { id: "g3", codigo: "G-03", qtd_aplicacoes: 0 },
      { id: "g1", codigo: "G-01", qtd_aplicacoes: 2 },
    ];
    expect(glebasDeOrigem(glebas, "g1").map((g) => g.codigo)).toEqual(["G-02", "G-10"]);
  });
});

describe("aplicacoesDaGleba", () => {
  it("só as da gleba escolhida, na ordem de lá", () => {
    expect(aplicacoesDaGleba(origem, "g1").map((a) => a.id)).toEqual(["a1", "a2"]);
  });
});

describe("linhasParaCopiar", () => {
  it("leva só as marcadas, para a gleba de destino, sem a data da aplicação", () => {
    const linhas = linhasParaCopiar(origem, new Set(["a1"]), "g9", semHistorico);
    expect(linhas).toEqual([
      {
        gleba_id: "g9",
        aplicacao: 1,
        ingrediente_ativo: "GLIFOSATO",
        nome_comercial: "GLIFOX 480",
        preco: 31.5,
        unidade_medida: "L",
        dose_ha: 3,
        empresa: "AGRO EXEMPLO",
        vencimento: "2027-03-30",
      },
    ]);
    expect(linhas[0]).not.toHaveProperty("data_aplicacao");
  });

  it("leva o último vencimento do mesmo produto e fornecedor na safra de destino", () => {
    const ultimos = ultimosVencimentos([
      ...origem,
      {
        nome_comercial: "GLIFOX 480",
        empresa: "Agro Exemplo",
        data_aplicacao: "2026-11-10",
        vencimento: "2027-04-30",
      },
    ]);
    const linhas = linhasParaCopiar(origem, new Set(["a1", "a2"]), "g9", {
      ultimos,
      mesmaSafra: true,
    });
    // a2 não tem fornecedor nem vencimento: fica em branco
    expect(linhas.map((l) => l["vencimento"])).toEqual(["2027-04-30", null]);
  });

  it("de outra safra, sem histórico no destino, o vencimento fica em branco", () => {
    const [linha] = linhasParaCopiar(origem, new Set(["a1"]), "g9", {
      ...semHistorico,
      mesmaSafra: false,
    });
    expect(linha!["vencimento"]).toBeNull();
  });

  it("não leva id nem campos calculados (a rota recalcula pela área do destino)", () => {
    const [linha] = linhasParaCopiar(origem, new Set(["a1"]), "g9", semHistorico);
    expect(Object.keys(linha!).sort()).toEqual(
      ["gleba_id", "vencimento", ...CAMPOS_COPIADOS].sort(),
    );
  });

  it("mantém a ordem da origem e limpa texto vazio e espaços", () => {
    const linhas = linhasParaCopiar(origem, new Set(["a2", "a1"]), "g9", semHistorico);
    expect(linhas.map((l) => l["nome_comercial"])).toEqual(["GLIFOX 480", "INSETEX"]);
    expect(linhas[1]).toMatchObject({ ingrediente_ativo: null, empresa: null, dose_ha: 0.3 });
  });

  it("nada marcado, nada copiado", () => {
    expect(linhasParaCopiar(origem, new Set(), "g9", semHistorico)).toEqual([]);
  });

  it("recusa copiar a gleba nela mesma", () => {
    expect(() => linhasParaCopiar(origem, new Set(["a1"]), "g1", semHistorico)).toThrow(/mesma/);
  });
});

describe("total na gleba de destino", () => {
  it("preço × dose × área do destino", () => {
    // 31,50 × 3 × 100 ha
    expect(totalNoDestino(origem[0]!, 100)).toBe(9450);
    // mesma aplicação numa gleba menor custa menos
    expect(totalNoDestino(origem[0]!, "12.5")).toBe(1181.25);
  });

  it("soma só as marcadas", () => {
    // (31,5 × 3 + 112,4 × 0,3) × 10 ha = (94,5 + 33,72) × 10
    expect(somaNoDestino(origem, new Set(["a1", "a2"]), 10)).toBe(1282.2);
    expect(somaNoDestino(origem, new Set(["a2"]), 10)).toBe(337.2);
    expect(somaNoDestino(origem, new Set(), 10)).toBe(0);
  });
});

describe("caixas de marcar", () => {
  it("alterna uma", () => {
    const m = alternar(new Set(["a1"]), "a2");
    expect([...m].sort()).toEqual(["a1", "a2"]);
    expect([...alternar(m, "a1")]).toEqual(["a2"]);
  });

  it("cabeçalho marca todas; com todas marcadas, desmarca", () => {
    const g1 = aplicacoesDaGleba(origem, "g1");
    expect([...alternarTodas(g1, new Set(["a1"]))].sort()).toEqual(["a1", "a2"]);
    expect(alternarTodas(g1, new Set(["a1", "a2"])).size).toBe(0);
  });

  it("texto do botão", () => {
    expect(rotuloCopiar(0)).toBe("Marque o que copiar");
    expect(rotuloCopiar(1)).toBe("Copiar 1 aplicação");
    expect(rotuloCopiar(5)).toBe("Copiar 5 aplicações");
  });
});
