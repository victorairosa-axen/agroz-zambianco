import { describe, expect, it } from "vitest";
import {
  MAX_SUGESTOES,
  acaoDaTecla,
  celulaVazia,
  filtrarSugestoes,
  itemAceito,
  montarReferencias,
  moverDestaque,
  normalizar,
  opcoesDePreco,
  propostaDoProduto,
  soVazios,
  sugestoesPara,
  trechoDestacado,
  ultimoPrecoDiferente,
  type LinhaAplicacao,
  type ValorUsado,
} from "./sugestoes";

// dados de exemplo: nomes de produto ilustrativos, não são lançamentos reais
const linhas: LinhaAplicacao[] = [
  {
    nome_comercial: "ROUNDUP ORIGINAL",
    ingrediente_ativo: "GLIFOSATO",
    unidade_medida: "L",
    empresa: "AGRO SUL",
    preco: 28.5,
    data_aplicacao: "2025-10-01",
    created_at: "2025-09-20T10:00:00Z",
  },
  {
    nome_comercial: "ROUNDUP ORIGINAL",
    ingrediente_ativo: "GLIFOSATO",
    unidade_medida: "L",
    empresa: "COOPERATIVA",
    preco: 31.9,
    data_aplicacao: "2026-10-05",
    created_at: "2026-09-30T10:00:00Z",
  },
  {
    // o uso mais recente não tem preço: o preço vem do anterior
    nome_comercial: "Roundup Original",
    ingrediente_ativo: null,
    unidade_medida: "L",
    empresa: null,
    preco: 0,
    data_aplicacao: "2026-11-20",
    created_at: "2026-11-01T10:00:00Z",
  },
  {
    nome_comercial: "GLIZ 480",
    ingrediente_ativo: "GLIFOSATO",
    unidade_medida: "L",
    empresa: "AGRO SUL",
    preco: 22,
    data_aplicacao: "2026-10-10",
    created_at: "2026-10-01T10:00:00Z",
  },
  {
    nome_comercial: "ÁTRIO",
    ingrediente_ativo: "ATRAZINA",
    unidade_medida: "KG",
    empresa: "AGRO SUL",
    preco: 40,
    data_aplicacao: null,
    created_at: "2026-08-01T10:00:00Z",
  },
];

describe("normalizar", () => {
  it("ignora maiúsculas, acentos e espaços", () => {
    expect(normalizar("  Átrio   Gold ")).toBe("atrio gold");
    expect(normalizar(null)).toBe("");
  });
});

describe("montarReferencias", () => {
  const ref = montarReferencias(linhas);

  it("junta grafias iguais sem olhar maiúscula/acento e conta os usos", () => {
    const roundup = ref.valores.nome_comercial.find(
      (v) => normalizar(v.valor) === "roundup original",
    );
    expect(roundup?.usos).toBe(3);
    // a grafia mostrada é a do uso mais recente
    expect(roundup?.valor).toBe("Roundup Original");
    expect(roundup?.ultimo).toBe("2026-11-20");
  });

  it("usa a data do lançamento quando a aplicação não tem data", () => {
    const atrio = ref.valores.nome_comercial.find((v) => v.valor === "ÁTRIO");
    expect(atrio?.ultimo).toBe("2026-08-01");
  });

  it("guarda o último uso do produto, campo a campo, e o preço mais recente maior que zero", () => {
    const uso = ref.produtos["roundup original"];
    expect(uso).toMatchObject({
      ingrediente_ativo: "GLIFOSATO",
      unidade_medida: "L",
      empresa: "COOPERATIVA",
      preco: 31.9,
    });
    expect(uso?.precos.map((p) => p.preco)).toEqual([31.9, 28.5]);
  });

  it("ignora valores vazios", () => {
    expect(ref.valores.empresa.map((v) => v.valor).sort()).toEqual(["AGRO SUL", "COOPERATIVA"]);
  });
});

describe("último preço", () => {
  // o caso contado pelo cliente: R$ 28 no mês passado, R$ 26 ontem
  const mesPassado: LinhaAplicacao = {
    nome_comercial: "INSETEX",
    unidade_medida: "LITRO",
    empresa: "COOPERATIVA",
    preco: 28,
    data_aplicacao: "2026-11-20",
    created_at: "2026-11-20T10:00:00Z",
  };
  const ontem: LinhaAplicacao = {
    ...mesPassado,
    empresa: "REVENDA EXEMPLO",
    preco: 26,
    data_aplicacao: "2026-12-20",
    created_at: "2026-12-20T10:00:00Z",
  };
  // copiada hoje de outra gleba: sem data e com o preço antigo da origem
  const copiadaHoje: LinhaAplicacao = {
    ...mesPassado,
    data_aplicacao: null,
    created_at: "2026-12-21T10:00:00Z",
  };
  const uso = (l: LinhaAplicacao[]) => montarReferencias(l).produtos["insetex"]!;

  it("28 no mês passado e 26 ontem: sugere 26, em qualquer ordem", () => {
    expect(uso([mesPassado, ontem])).toMatchObject({
      preco: 26,
      precos: [{ preco: 26, data: "2026-12-20" }, { preco: 28 }],
    });
    expect(uso([ontem, mesPassado])).toMatchObject({
      preco: 26,
      precos: [{ preco: 26, data: "2026-12-20" }, { preco: 28 }],
    });
  });

  it("linha copiada depois, sem data e a 28, não passa na frente dos 26", () => {
    expect(uso([copiadaHoje, mesPassado, ontem])).toMatchObject({
      preco: 26,
      empresa: "REVENDA EXEMPLO",
    });
  });

  it("só linhas sem data: vale a lançada por último", () => {
    const antiga = { ...copiadaHoje, preco: 30, created_at: "2026-10-01T10:00:00Z" };
    expect(uso([antiga, copiadaHoje])).toMatchObject({
      preco: 28,
      precos: [{ preco: 28, data: null }, { preco: 30 }],
    });
  });

  it("ano digitado errado conta como sem data", () => {
    const errada = { ...mesPassado, preco: 99, data_aplicacao: "0202-12-21" };
    expect(uso([errada, ontem]).preco).toBe(26);
  });

  it("avisa na cópia quando o último preço é outro, na mesma unidade", () => {
    const ref = montarReferencias([mesPassado, ontem]);
    expect(ultimoPrecoDiferente(mesPassado, ref)).toEqual({
      preco: 26,
      data: "2026-12-20",
      empresa: "REVENDA EXEMPLO",
      unidade_medida: "LITRO",
    });
    expect(ultimoPrecoDiferente({ ...mesPassado, unidade_medida: "LITROS" }, ref)).not.toBeNull();
    expect(ultimoPrecoDiferente(ontem, ref)).toBeNull();
    expect(ultimoPrecoDiferente({ ...mesPassado, unidade_medida: "KG" }, ref)).toBeNull();
    expect(ultimoPrecoDiferente(mesPassado, undefined)).toBeNull();
  });

  it("oferece até 3 preços, os com data antes, sem repetir preço e fornecedor", () => {
    const repetido = { ...ontem, data_aplicacao: "2026-12-10" };
    const outubro = { ...mesPassado, preco: 30, data_aplicacao: "2026-10-05" };
    const ref = montarReferencias([copiadaHoje, outubro, repetido, mesPassado, ontem]);
    expect(opcoesDePreco(ref, mesPassado)).toEqual([
      { valor: "26,00", detalhe: "REVENDA EXEMPLO · 20/12/2026" },
      { valor: "28,00", detalhe: "COOPERATIVA · 20/11/2026" },
      { valor: "30,00", detalhe: "COOPERATIVA · 05/10/2026" },
    ]);
  });

  it("linha sem data aparece como 'sem data', e outra unidade é dita", () => {
    const semData = { ...copiadaHoje, preco: 29, unidade_medida: "KG" };
    const ref = montarReferencias([semData, ontem]);
    expect(opcoesDePreco(ref, ontem)).toEqual([
      { valor: "26,00", detalhe: "REVENDA EXEMPLO · 20/12/2026" },
      { valor: "29,00", detalhe: "por KG · COOPERATIVA · sem data" },
    ]);
    expect(opcoesDePreco(ref, { nome_comercial: "NUNCA USADO" })).toEqual([]);
  });
});

describe("filtrarSugestoes", () => {
  const v = (valor: string, usos: number, ultimo: string | null): ValorUsado => ({
    valor,
    usos,
    ultimo,
  });

  it("começa-com vem antes de contém", () => {
    const valores = [v("ROUNDUP GLIFOSATO", 9, "2026-01-01"), v("GLIFOSATO", 1, "2020-01-01")];
    expect(filtrarSugestoes(valores, "glif").map((x) => x.valor)).toEqual([
      "GLIFOSATO",
      "ROUNDUP GLIFOSATO",
    ]);
  });

  it("ignora maiúscula e acento no que se digita", () => {
    expect(filtrarSugestoes([v("ÁTRIO", 1, null)], "atr")).toHaveLength(1);
    expect(filtrarSugestoes([v("atrio", 1, null)], "ÁTR")).toHaveLength(1);
  });

  it("ordena por mais usado, depois mais recente, depois alfabética", () => {
    const valores = [
      v("BETA", 2, "2026-01-01"),
      v("BRAVO", 5, "2020-01-01"),
      v("BOLA", 2, "2026-06-01"),
      v("BALA", 2, "2026-06-01"),
    ];
    expect(filtrarSugestoes(valores, "b").map((x) => x.valor)).toEqual([
      "BRAVO",
      "BALA",
      "BOLA",
      "BETA",
    ]);
  });

  it(`mostra no máximo ${MAX_SUGESTOES}`, () => {
    const muitos = Array.from({ length: 20 }, (_, i) => v(`PRODUTO ${i}`, 1, null));
    expect(filtrarSugestoes(muitos, "prod")).toHaveLength(MAX_SUGESTOES);
  });

  it("sem texto, sem lista", () => {
    expect(filtrarSugestoes([v("A", 1, null)], "   ")).toEqual([]);
  });
});

describe("teclado da lista", () => {
  it("Tab aceita e segue; Shift+Tab não interfere", () => {
    expect(acaoDaTecla("Tab", false, 3)).toBe("aceitar-e-seguir");
    expect(acaoDaTecla("Tab", true, 3)).toBeNull();
  });

  it("Enter aceita, Esc fecha, setas movem o destaque", () => {
    expect(acaoDaTecla("Enter", false, 3)).toBe("aceitar");
    expect(acaoDaTecla("Escape", false, 3)).toBe("fechar");
    expect(acaoDaTecla("ArrowDown", false, 3)).toBe("descer");
    expect(acaoDaTecla("ArrowUp", false, 3)).toBe("subir");
  });

  it("sem sugestões, nenhuma tecla é capturada (a grade segue como hoje)", () => {
    for (const tecla of ["Tab", "Enter", "Escape", "ArrowDown", "ArrowUp"]) {
      expect(acaoDaTecla(tecla, false, 0)).toBeNull();
    }
  });

  it("outras teclas seguem para o campo", () => {
    expect(acaoDaTecla("ArrowLeft", false, 3)).toBeNull();
    expect(acaoDaTecla("a", false, 3)).toBeNull();
  });

  it("o destaque dá a volta nas pontas", () => {
    expect(moverDestaque(0, 3, 1)).toBe(1);
    expect(moverDestaque(2, 3, 1)).toBe(0);
    expect(moverDestaque(0, 3, -1)).toBe(2);
  });

  it("aceita o destacado; sem destaque, o primeiro", () => {
    expect(itemAceito(["a", "b", "c"], 2)).toBe("c");
    expect(itemAceito(["a", "b", "c"], -1)).toBe("a");
    expect(itemAceito(["a", "b", "c"], 9)).toBe("a");
  });
});

describe("preencher só o que está vazio", () => {
  it("célula vazia: sem texto, traço, ou zero nas numéricas", () => {
    expect(celulaVazia("")).toBe(true);
    expect(celulaVazia("  ")).toBe(true);
    expect(celulaVazia("—")).toBe(true);
    expect(celulaVazia("0,00", true)).toBe(true);
    expect(celulaVazia("0,00", false)).toBe(false);
    expect(celulaVazia("1.234,50", true)).toBe(false);
  });

  it("nunca sobrescreve o que a pessoa digitou", () => {
    const fica = soVazios(
      { ingrediente_ativo: "MEU TEXTO", unidade_medida: "", empresa: undefined, preco: "12,00" },
      { ingrediente_ativo: "GLIFOSATO", unidade_medida: "L", empresa: "AGRO SUL", preco: "31,90" },
      new Set(["preco"]),
    );
    expect(fica).toEqual({ unidade_medida: "L", empresa: "AGRO SUL" });
  });

  it("preço zero conta como vazio e recebe o último preço", () => {
    expect(soVazios({ preco: "0,00" }, { preco: "31,90" }, new Set(["preco"]))).toEqual({
      preco: "31,90",
    });
  });

  it("a proposta do produto traz ingrediente, unidade, fornecedor e preço", () => {
    const ref = montarReferencias(linhas);
    expect(propostaDoProduto(ref.produtos["roundup original"])).toEqual({
      ingrediente_ativo: "GLIFOSATO",
      unidade_medida: "L",
      empresa: "COOPERATIVA",
      preco: "31,90",
    });
    expect(propostaDoProduto(undefined)).toEqual({});
  });
});

describe("trechoDestacado", () => {
  it("acha o trecho sem olhar maiúscula e acento e preserva a grafia", () => {
    expect(trechoDestacado("ÁTRIO GOLD", "atr")).toEqual(["", "ÁTR", "IO GOLD"]);
    expect(trechoDestacado("ROUNDUP GLIFOSATO", "glif")).toEqual(["ROUNDUP ", "GLIF", "OSATO"]);
    expect(trechoDestacado("ROUNDUP ORIGINAL", "p o")).toEqual(["ROUNDU", "P O", "RIGINAL"]);
  });
  it("sem achado devolve o valor inteiro", () => {
    expect(trechoDestacado("GLIZ", "xyz")).toEqual(["GLIZ", "", ""]);
  });
});

describe("sugestoesPara", () => {
  const ref = montarReferencias(linhas);

  it("no Produto mostra o princípio ativo e o último preço ao lado", () => {
    const [primeira] = sugestoesPara(ref, "nome_comercial", "round");
    expect(primeira).toEqual({ valor: "Roundup Original", detalhe: "GLIFOSATO · R$ 31,90/L" });
  });

  it("colunas sem sugestão ou sem referência devolvem lista vazia", () => {
    expect(sugestoesPara(ref, "dose_ha", "1")).toEqual([]);
    expect(sugestoesPara(undefined, "empresa", "a")).toEqual([]);
  });

  it("Fornecedor lista os distintos já usados", () => {
    expect(sugestoesPara(ref, "empresa", "agro").map((s) => s.valor)).toEqual(["AGRO SUL"]);
  });
});
