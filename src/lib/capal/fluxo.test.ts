import { describe, expect, it } from "vitest";
import { contaIdDaMatricula } from "./lote";
import {
  CAPAL_NOS_TOTAIS_DO_FLUXO,
  contaEntraNoFluxo,
  contasDestinoImportacao,
  ehContaCapal,
  filtroDoFluxoGeral,
  PREFIXO_CONTA_CAPAL,
} from "./fluxo";

describe("destino de extrato importado à mão (R38)", () => {
  const contas = [
    { id: contaIdDaMatricula("8060"), nome: "CAPAL 8060" },
    { id: "sicredi", nome: "Sicredi" },
    { id: contaIdDaMatricula("1234"), nome: "CAPAL 1234" },
    { id: "bb", nome: "Banco do Brasil" },
  ];

  it("nunca oferece conta CAPAL, mesmo com o D4 ligado", () => {
    expect(CAPAL_NOS_TOTAIS_DO_FLUXO).toBe(true);
    const destino = contasDestinoImportacao(contas);
    expect(destino.map((c) => c.id)).toEqual(["bb", "sicredi"]);
    expect(destino.some((c) => ehContaCapal(c.id))).toBe(false);
  });

  it("ordena por nome: a primeira (pré-selecionada) não depende da ordem do banco", () => {
    expect(contasDestinoImportacao([...contas].reverse())[0]?.id).toBe("bb");
  });

  it("não altera a lista recebida e aceita lista vazia", () => {
    const copia = [...contas];
    contasDestinoImportacao(contas);
    expect(contas).toEqual(copia);
    expect(contasDestinoImportacao([])).toEqual([]);
  });

  it("ehContaCapal só reconhece o prefixo da coleta", () => {
    expect(ehContaCapal(contaIdDaMatricula("1234"))).toBe(true);
    expect(ehContaCapal("bb")).toBe(false);
    expect(ehContaCapal(null)).toBe(false);
    expect(ehContaCapal(undefined)).toBe(false);
  });
});

describe("conta CAPAL no fluxo geral (D4)", () => {
  it("padrão (decisão de 2026-12-07): a CAPAL entra nos totais, junto com banco e sem conta", () => {
    expect(CAPAL_NOS_TOTAIS_DO_FLUXO).toBe(true);
    expect(contaEntraNoFluxo(contaIdDaMatricula("1234"))).toBe(true);
    expect(contaEntraNoFluxo("bb")).toBe(true);
    expect(contaEntraNoFluxo("sicredi")).toBe(true);
    expect(contaEntraNoFluxo(null)).toBe(true);
    expect(contaEntraNoFluxo(undefined)).toBe(true);
    expect(filtroDoFluxoGeral()).toBeNull();
  });

  it("o prefixo é o mesmo da conta que a coleta cria", () => {
    expect(contaIdDaMatricula("1234").startsWith(PREFIXO_CONTA_CAPAL)).toBe(true);
  });

  it("com a CAPAL fora: banco e lançamento sem conta continuam no fluxo", () => {
    expect(contaEntraNoFluxo(contaIdDaMatricula("1234"), false)).toBe(false);
    expect(contaEntraNoFluxo("bb", false)).toBe(true);
    expect(contaEntraNoFluxo(null, false)).toBe(true);
    expect(contaEntraNoFluxo(undefined, false)).toBe(true);
    expect(filtroDoFluxoGeral(false)).toBe("conta_id.is.null,conta_id.not.like.capal-*");
  });

  it("com a CAPAL dentro: nenhum filtro no banco", () => {
    expect(filtroDoFluxoGeral(true)).toBeNull();
    expect(contaEntraNoFluxo(contaIdDaMatricula("1234"), true)).toBe(true);
  });
});
