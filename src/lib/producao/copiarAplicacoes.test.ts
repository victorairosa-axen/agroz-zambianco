import { describe, expect, it } from "vitest";
import {
  CAMPOS_COPIADOS,
  DATA_INCOMPLETA,
  alternar,
  alternarTodas,
  aplicacoesDaGleba,
  glebasDeOrigem,
  linhasDaPrevia,
  linhasParaCopiar as corpoDaCopia,
  rotuloCopiar,
  somaNoDestino,
  totalNoDestino,
  type AplicacaoOrigem,
  type EscolhaDaLinha,
} from "./copiarAplicacoes";
import { montarReferencias } from "./sugestoes";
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

const semHistorico = {
  ultimos: ultimosVencimentos([]),
  mesmaSafra: true,
  referencias: undefined,
};
type Contexto = Parameters<typeof linhasDaPrevia>[2];
/** do lançamento da origem ao corpo da gravação, sem escolhas */
const linhasParaCopiar = (
  a: AplicacaoOrigem[],
  marcadas: Set<string>,
  destino: string,
  contexto: Contexto,
) => corpoDaCopia(linhasDaPrevia(a, {}, contexto), marcadas, destino);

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
      ...semHistorico,
      ultimos,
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

describe("escolhas na prévia", () => {
  // o último GLIFOX saiu a 33, de outro fornecedor
  const referencias = montarReferencias([
    ...origem,
    {
      nome_comercial: "GLIFOX 480",
      unidade_medida: "L",
      empresa: "REVENDA",
      preco: 33,
      data_aplicacao: "2026-12-20",
    },
  ]);
  const contexto = { ...semHistorico, referencias };
  const previa = (e: Record<string, EscolhaDaLinha> = {}, c: Contexto = contexto) =>
    linhasDaPrevia(origem, e, c);
  const todas = new Set(["a1", "a2"]);

  it("o padrão é o preço da origem, com o último como opção", () => {
    const [a1, a2] = previa();
    expect(a1).toMatchObject({
      preco: "31.5",
      usaUltimoPreco: false,
      ultimoPreco: { preco: 33, empresa: "REVENDA", data: "2026-12-20" },
    });
    // o último preço do INSETEX é o da própria linha: nada a escolher
    expect(a2!.ultimoPreco).toBeNull();
  });

  it("escolher o último preço muda a linha, o rodapé e o que é gravado", () => {
    const ultimoPreco = previa()[0]!.ultimoPreco!;
    const linhas = previa({ a1: { ultimoPreco } });
    // 33 × 3 × 10 ha; antes 945
    expect(totalNoDestino(previa()[0]!, 10)).toBe(945);
    expect(totalNoDestino(linhas[0]!, 10)).toBe(990);
    expect(somaNoDestino(linhas, todas, 10)).toBe(1327.2);
    const corpo = corpoDaCopia(linhas, todas, "g9");
    // só o preço muda; o fornecedor continua o da linha
    expect(corpo[0]).toMatchObject({ preco: 33, empresa: "AGRO EXEMPLO" });
    expect(corpo[1]).toMatchObject({ preco: 112.4 });
    // voltar para o da origem
    expect(previa({ a1: { ultimoPreco: undefined } })[0]!.preco).toBe("31.5");
  });

  it("o preço escolhido não troca se chegar outro mais novo depois", () => {
    const ultimoPreco = previa()[0]!.ultimoPreco!;
    const maisNovo = montarReferencias([
      { ...origem[0]!, preco: 40, data_aplicacao: "2026-12-21" },
    ]);
    const [a1] = previa({ a1: { ultimoPreco } }, { ...contexto, referencias: maisNovo });
    expect(a1).toMatchObject({ preco: 33, ultimoPreco: { preco: 33 } });
  });

  it("vencimento: sugestão, alterado e limpo", () => {
    expect(previa()[0]).toMatchObject({
      vencimento: "2027-03-30",
      vencimentoSugerido: { empresa: "AGRO EXEMPLO", data: "2026-10-01" },
    });
    const alterado = previa({ a1: { vencimento: "2027-07-07" } })[0]!;
    expect(alterado).toMatchObject({ vencimento: "2027-07-07", vencimentoSugerido: null });
    const limpo = previa({ a1: { vencimento: "" } });
    expect(limpo[0]).toMatchObject({ vencimento: null, vencimentoSugerido: null });
    expect(corpoDaCopia(limpo, todas, "g9")[0]!["vencimento"]).toBeNull();
  });

  it("data pela metade ou com ano errado não vai em branco sem avisar", () => {
    for (const vencimento of [DATA_INCOMPLETA, "0202-07-07"]) {
      const linhas = previa({ a1: { vencimento } });
      expect(linhas[0]).toMatchObject({ vencimento: null, vencimentoInvalido: true });
      expect(() => corpoDaCopia(linhas, todas, "g9")).toThrow(/vencimento de GLIFOX 480/);
      // desmarcada, não atrapalha as outras
      expect(corpoDaCopia(linhas, new Set(["a2"]), "g9")).toHaveLength(1);
    }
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
