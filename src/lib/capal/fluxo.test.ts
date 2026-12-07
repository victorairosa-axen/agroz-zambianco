import { describe, expect, it } from "vitest";
import { contaIdDaMatricula } from "./lote";
import {
  CAPAL_NOS_TOTAIS_DO_FLUXO,
  contaEntraNoFluxo,
  filtroDoFluxoGeral,
  PREFIXO_CONTA_CAPAL,
} from "./fluxo";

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
