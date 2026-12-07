import { describe, expect, it } from "vitest";
import { opcoesFiltroConta, passaFiltroConta, SEM_CONTA, TODAS_AS_CONTAS } from "./filtroConta";

// Linhas fictícias do extrato: banco, CAPAL e lançamento manual sem conta.
const extrato = [
  { id: "1", conta_id: "bb" },
  { id: "2", conta_id: "capal-1234" },
  { id: "3", conta_id: null },
  { id: "4", conta_id: "bb" },
];
const filtrar = (filtro: string) =>
  extrato.filter((r) => passaFiltroConta(r.conta_id, filtro)).map((r) => r.id);

describe("filtro Conta bancária do Extrato (R39)", () => {
  it("Todas as contas não filtra", () => {
    expect(filtrar(TODAS_AS_CONTAS)).toEqual(["1", "2", "3", "4"]);
  });

  it("uma conta mostra só as linhas dela", () => {
    expect(filtrar("bb")).toEqual(["1", "4"]);
    expect(filtrar("capal-1234")).toEqual(["2"]);
  });

  it("Sem conta mostra só os lançamentos sem conta", () => {
    expect(filtrar(SEM_CONTA)).toEqual(["3"]);
  });

  it("conta sem linhas devolve lista vazia", () => {
    expect(filtrar("sicredi")).toEqual([]);
  });

  it("opções: todas, cada conta e 'Sem conta' só quando há linha sem conta", () => {
    const contas = [
      { id: "bb", nome: "Banco do Brasil" },
      { id: "capal-1234", nome: "CAPAL 1234" },
    ];
    expect(opcoesFiltroConta(contas, extrato).map((o) => o.v)).toEqual([
      TODAS_AS_CONTAS,
      "bb",
      "capal-1234",
      SEM_CONTA,
    ]);
    expect(
      opcoesFiltroConta(
        contas,
        extrato.filter((r) => r.conta_id),
      ).map((o) => o.v),
    ).not.toContain(SEM_CONTA);
  });
});
