import { describe, expect, it } from "vitest";
import { contaIdDaMatricula } from "./lote";
import {
  CAPAL_NOS_TOTAIS_DO_FLUXO,
  contaEntraNoFluxo,
  filtroDoFluxoGeral,
  PREFIXO_CONTA_CAPAL,
} from "./fluxo";

describe("conta CAPAL no fluxo geral (D4)", () => {
  it("por ora fica fora; banco e lançamento sem conta continuam", () => {
    expect(CAPAL_NOS_TOTAIS_DO_FLUXO).toBe(false);
    expect(contaEntraNoFluxo(contaIdDaMatricula("1234"))).toBe(false);
    expect(contaEntraNoFluxo("bb")).toBe(true);
    expect(contaEntraNoFluxo("sicredi")).toBe(true);
    expect(contaEntraNoFluxo(null)).toBe(true);
    expect(contaEntraNoFluxo(undefined)).toBe(true);
  });

  it("o prefixo é o mesmo da conta que a coleta cria", () => {
    expect(contaIdDaMatricula("1234").startsWith(PREFIXO_CONTA_CAPAL)).toBe(true);
  });

  it("filtro do banco mantém os lançamentos sem conta e some quando a CAPAL entra", () => {
    expect(filtroDoFluxoGeral()).toBe("conta_id.is.null,conta_id.not.like.capal-*");
    expect(filtroDoFluxoGeral(true)).toBeNull();
    expect(contaEntraNoFluxo(contaIdDaMatricula("1234"), true)).toBe(true);
  });
});
