import { describe, expect, it } from "vitest";
import {
  SEM_PRODUTOR,
  TODOS_PRODUTORES,
  cronogramaDeAplicacoes,
  glebasComProdutor,
  normalizarFiltroProdutor,
  numeroDaGleba,
  passaFiltroProdutor,
  produtorIdPorNome,
  recortarPorProdutor,
  type PartesSafra,
  type Produtor,
} from "./produtores";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PRODUTORES: Produtor[] = [
  { id: A, nome: "Produtor A", matricula_capal: "11111" },
  { id: B, nome: "Produtor B", matricula_capal: null },
];

describe("numeroDaGleba", () => {
  it("pega o número do talhão no começo do código", () => {
    expect(numeroDaGleba("32A")).toBe("32");
    expect(numeroDaGleba("32.F")).toBe("32");
    expect(numeroDaGleba("3.B")).toBe("3");
    expect(numeroDaGleba("6")).toBe("6");
    expect(numeroDaGleba(" 07")).toBe("7");
  });
  it("sem número no começo não tem produtor pela regra", () => {
    expect(numeroDaGleba("A1")).toBeNull();
    expect(numeroDaGleba(null)).toBeNull();
  });
});

describe("filtro de produtor", () => {
  it("normaliza o valor da URL", () => {
    expect(normalizarFiltroProdutor(undefined)).toBe(TODOS_PRODUTORES);
    expect(normalizarFiltroProdutor("")).toBe(TODOS_PRODUTORES);
    expect(normalizarFiltroProdutor("sem")).toBe(SEM_PRODUTOR);
    expect(normalizarFiltroProdutor(A.toUpperCase())).toBe(A);
    // lixo não vira filtro que esconde tudo
    expect(normalizarFiltroProdutor("1 or 1=1")).toBe(TODOS_PRODUTORES);
  });
  it("decide se a gleba passa", () => {
    expect(passaFiltroProdutor(null, TODOS_PRODUTORES)).toBe(true);
    expect(passaFiltroProdutor(null, SEM_PRODUTOR)).toBe(true);
    expect(passaFiltroProdutor(A, SEM_PRODUTOR)).toBe(false);
    expect(passaFiltroProdutor(A, A)).toBe(true);
    expect(passaFiltroProdutor(B, A)).toBe(false);
  });
});

describe("glebasComProdutor e produtorIdPorNome", () => {
  it("junta dono e nome à gleba da view", () => {
    const r = glebasComProdutor(
      [{ id: "g1" }, { id: "g2" }, { id: "g3" }],
      [
        { id: "g1", produtor_id: A },
        { id: "g2", produtor_id: null },
      ],
      PRODUTORES,
    );
    expect(r).toEqual([
      { id: "g1", produtor_id: A, produtor_nome: "Produtor A" },
      { id: "g2", produtor_id: null, produtor_nome: null },
      { id: "g3", produtor_id: null, produtor_nome: null },
    ]);
  });
  it("acha o produtor pelo nome, sem caixa; vazio tira, desconhecido recusa", () => {
    expect(produtorIdPorNome(" produtor b ", PRODUTORES)).toBe(B);
    expect(produtorIdPorNome("", PRODUTORES)).toBeNull();
    expect(produtorIdPorNome("Fulano", PRODUTORES)).toBeUndefined();
  });
});

describe("cronogramaDeAplicacoes", () => {
  it("soma por vencimento e fornecedor, como a view", () => {
    const r = cronogramaDeAplicacoes("s1", [
      { vencimento: "2027-03-30", empresa: "CAPAL", total_ha: "100.5", status: "pago" },
      { vencimento: "2027-03-30", empresa: "CAPAL", total_ha: 50, status: "planejado" },
      { vencimento: "2027-03-30", empresa: null, total_ha: 10, status: "planejado" },
      { vencimento: "2026-12-15", empresa: "OURO", total_ha: 7, status: "aplicado" },
      { vencimento: null, empresa: "CAPAL", total_ha: 999, status: "planejado" },
    ]);
    expect(r).toEqual([
      expect.objectContaining({
        vencimento: "2026-12-15",
        empresa: "OURO",
        valor: 7,
        valor_pago: null,
      }),
      expect.objectContaining({
        vencimento: "2027-03-30",
        ano: 2027,
        mes: 3,
        empresa: "CAPAL",
        valor: 150.5,
        itens: 2,
        itens_pagos: 1,
        valor_pago: 100.5,
      }),
      expect.objectContaining({ vencimento: "2027-03-30", empresa: "SEM FORNECEDOR", valor: 10 }),
    ]);
  });
});

describe("recortarPorProdutor", () => {
  const partes: PartesSafra = {
    safra: {
      id: "s1",
      codigo: "SOJA 26/27",
      glebas: 3,
      area_ha: 60,
      custo_total: 600,
      frete_total: 77,
    },
    glebas: [
      { id: "g1", codigo: "1", produtor_id: A, area_ha: 10, area_alq: 4, custo_total: 100 },
      { id: "g2", codigo: "2A", produtor_id: A, area_ha: 20, area_alq: 8, custo_total: 300 },
      { id: "g3", codigo: "3", produtor_id: null, area_ha: 30, area_alq: 12, custo_total: 200 },
    ],
    aplicacoes: [
      {
        gleba_id: "g1",
        vencimento: "2027-03-30",
        empresa: "CAPAL",
        total_ha: 100,
        status: "planejado",
      },
      { gleba_id: "g2", vencimento: "2027-03-30", empresa: "CAPAL", total_ha: 300, status: "pago" },
      {
        gleba_id: "g3",
        vencimento: "2027-03-30",
        empresa: "CAPAL",
        total_ha: 200,
        status: "planejado",
      },
    ],
    produtividade: [
      { gleba_id: "g1", kg_colhidos: 6000, viagens: 1 },
      { gleba_id: "g3", kg_colhidos: 9000, viagens: 2 },
    ],
    colheita: [
      { gleba_id: "g1", gleba_codigo: "1", peso_liquido: 6000 },
      { gleba_id: null, gleba_codigo: "2A", peso_liquido: 1 },
      { gleba_id: null, gleba_codigo: "3", peso_liquido: 9000 },
    ],
    cronograma: [{ vencimento: "2027-03-30", empresa: "CAPAL", valor: 600 }],
  };

  it("com todos, devolve a safra inteira sem mexer", () => {
    expect(recortarPorProdutor(partes, TODOS_PRODUTORES)).toBe(partes);
  });

  it("com um produtor, recorta e refaz totais e cronograma", () => {
    const r = recortarPorProdutor(partes, A);
    expect(r.glebas.map((g) => g.id)).toEqual(["g1", "g2"]);
    expect(r.aplicacoes).toHaveLength(2);
    expect(r.colheita.map((c) => c["gleba_codigo"])).toEqual(["1", "2A"]);
    expect(r.safra).toMatchObject({
      glebas: 2,
      area_ha: 30,
      area_alq: 12,
      custo_total: 400,
      custo_ha: 400 / 30,
      custo_alq: 400 / 12,
      kg_colhidos: 6000,
      viagens: 1,
      kg_por_ha: 200,
      frete_total: 77, // frete é por caminhão: fica inteiro
    });
    expect(r.cronograma).toEqual([
      expect.objectContaining({ valor: 400, itens: 2, itens_pagos: 1, valor_pago: 300 }),
    ]);
  });

  it("sem produtor mostra só as glebas soltas", () => {
    const r = recortarPorProdutor(partes, SEM_PRODUTOR);
    expect(r.glebas.map((g) => g.id)).toEqual(["g3"]);
    expect(r.safra["custo_total"]).toBe(200);
  });

  it("produtor sem gleba na safra zera os números sem dividir por zero", () => {
    const r = recortarPorProdutor(partes, B);
    expect(r.glebas).toEqual([]);
    expect(r.safra).toMatchObject({ glebas: 0, area_ha: 0, custo_ha: 0, kg_por_ha: 0 });
    expect(r.cronograma).toEqual([]);
  });
});
