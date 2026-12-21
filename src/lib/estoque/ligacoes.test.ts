import { describe, expect, it } from "vitest";
import { nomeLimpo, sugerir } from "./ligacoes";
import { numeroDaNota, validarLigacao, validarNota } from "./notas";
import { ehGrupoAgricola, unidadeBase } from "./regras";

const ref = (produto: string, unidade = "L", preco: number | null = null) => ({
  produto,
  unidade,
  preco,
});
const melhor = (item: ReturnType<typeof ref>, ...produtos: ReturnType<typeof ref>[]) =>
  sugerir(item, produtos)[0];

describe("regras", () => {
  it("grupos agrícolas começam com 1 ou 45", () => {
    expect(["102", "117", "148", "45TS", "45CS"].every(ehGrupoAgricola)).toBe(true);
    expect(["201", "302", "401", "632", ""].some(ehGrupoAgricola)).toBe(false);
  });
  it("unidades", () => {
    expect(unidadeBase("litros")).toEqual({ base: "L", fator: 1 });
    expect(unidadeBase("TN")).toEqual({ base: "KG", fator: 1000 });
    expect(unidadeBase("K")).toEqual({ base: "K", fator: 1 });
    expect(unidadeBase(null)).toEqual({ base: "?", fator: 1 });
  });
});

describe("nomes", () => {
  it("tira embalagem (inclusive cortada), acento e SEM.SOJA", () => {
    expect(nomeLimpo("BELYAN (GL5LT)")).toBe("BELYAN");
    expect(nomeLimpo("SEM.SOJA 24423I2X (TMG PITANGU")).toBe("24423I2X");
    expect(nomeLimpo(" Prêmio  star ")).toBe("PREMIO STAR");
  });
});

describe("propostas de ligação", () => {
  it("nome parecido, fórmula, número e sinônimo", () => {
    expect(melhor(ref("BRAVONIL 720 (LT)"), ref("BRAVONIL"))).toMatchObject({ fator: 1 });
    expect(melhor(ref("TALISMAN (5LT)"), ref("TALISMA"))?.produto).toBe("TALISMA");
    expect(melhor(ref("ESTRAVON"), ref("EXTRAVON"))?.produto).toBe("EXTRAVON");
    expect(melhor(ref("FERT.08.28.16", "KG"), ref("08-28-16", "KG"))?.motivo).toBe("mesma fórmula");
    expect(melhor(ref("SEM.SOJA O580 IPRO", "K"), ref("NEO 580 IPRO", "KG"))).toMatchObject({
      motivo: "mesmo número no nome",
      fator: null,
    });
    expect(melhor(ref("UREIA PLUS", "KG"), ref("46-00-00", "KG"))?.produto).toBe("46-00-00");
    expect(
      melhor(ref("SUPERFOSFATO SIMPLES 20%P", "KG"), ref("SUPER FOSFATO SIMPLES", "KG")),
    ).toBeDefined();
  });
  it("não propõe o que não se parece", () => {
    expect(sugerir(ref("CONVICTO"), [ref("CURBIX"), ref("FOX XPRO"), ref("FLEX")])).toEqual([]);
    expect(sugerir(ref("ALLY"), [ref("ALTRIS")])).toEqual([]);
  });
  it("entre nomes parecidos, o preço próximo vem antes", () => {
    const r = sugerir(ref("PREMIO X", "L", 420), [
      ref("PREMIO", "L", 419),
      ref("PREMIO X STAR", "L", 180),
    ]);
    expect(r.map((c) => c.produto)).toEqual(["PREMIO", "PREMIO X STAR"]);
  });
});

describe("nota manual", () => {
  const boa = {
    produtor_id: "11111111-1111-4111-8111-111111111111",
    fornecedor: " Loja X ",
    numero: "",
    data: "2026-12-01",
    vencimento: "",
    produto: "Fox  Xpró",
    quantidade: "10.5",
    unidade: "l",
    valor: "0",
    destino: "agricola",
  };
  const erro = (b: object) => {
    const r = validarNota({ ...boa, ...b });
    return "erro" in r ? r.erro : null;
  };
  it("normaliza o que grava", () => {
    expect(validarNota(boa)).toEqual({
      nota: {
        produtor_id: boa.produtor_id,
        fornecedor: "Loja X",
        numero: null,
        data: "2026-12-01",
        vencimento: null,
        produto: "FOX XPRO",
        quantidade: 10.5,
        unidade: "L",
        valor: 0,
        destino: "agricola",
        categoria: null,
        observacao: null,
      },
    });
  });
  it("recusa o que não fecha", () => {
    expect(erro({ data: "2026-02-30" })).toMatch(/data/);
    expect(erro({ vencimento: "31/12/2026" })).toMatch(/vencimento/);
    expect(erro({ quantidade: 0 })).toMatch(/quantidade/);
    expect(erro({ valor: "" })).toMatch(/valor/);
    expect(erro({ produtor_id: "" })).toMatch(/produtor/);
    expect(erro({ produtor_id: "x" })).toMatch(/Produtor/);
    expect(erro({ destino: "frota" })).toMatch(/destino/);
  });
  it("na loja o produtor é opcional e a categoria nunca fica vazia", () => {
    const r = validarNota({ ...boa, destino: "loja", produtor_id: "", categoria: "x" });
    expect(r).toMatchObject({
      nota: { produtor_id: null, categoria: "outros", produto: "Fox  Xpró" },
    });
  });
  it("número da nota", () => {
    expect(numeroDaNota("NF 0021.49529")).toBe("2149529");
    expect(numeroDaNota("s/n")).toBeNull();
  });
});

describe("ligação", () => {
  const boa = {
    fonte: "nome",
    chave: "Estravon",
    produto: "extravon",
    unidade_base: "L",
    fator: 1,
  };
  it("normaliza os nomes e exige fator positivo e unidade do estoque", () => {
    expect(validarLigacao(boa)).toMatchObject({
      ligacao: { chave: "ESTRAVON", produto: "EXTRAVON", fator: 1 },
    });
    expect(validarLigacao({ ...boa, fator: 0 })).toHaveProperty("erro");
    expect(validarLigacao({ ...boa, unidade_base: "K" })).toHaveProperty("erro");
  });
});
