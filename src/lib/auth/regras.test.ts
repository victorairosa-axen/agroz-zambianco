import { describe, expect, it } from "vitest";
import { rotaExigeLogin, segredosBatem } from "./regras";

describe("rotaExigeLogin", () => {
  it("exige login em toda rota /api", () => {
    expect(rotaExigeLogin("/api/financeiro/fluxo/dados")).toBe(true);
    expect(rotaExigeLogin("/api/usuarios")).toBe(true);
    expect(rotaExigeLogin("/api/capal/contas")).toBe(true);
    expect(rotaExigeLogin("/api/capal/sincronizar/extra")).toBe(true);
  });
  it("libera só as rotas de ingestão dos coletores, que têm token próprio", () => {
    expect(rotaExigeLogin("/api/nfe/sincronizar")).toBe(false);
    expect(rotaExigeLogin("/api/capal/sincronizar")).toBe(false);
    expect(rotaExigeLogin("/api/capal/coletor/contas")).toBe(false);
  });
  it("não se aplica às páginas", () => {
    expect(rotaExigeLogin("/financeiro")).toBe(false);
    expect(rotaExigeLogin("/login")).toBe(false);
  });
});

describe("segredosBatem", () => {
  it("compara o conteúdo inteiro", () => {
    expect(segredosBatem("abc", "abc")).toBe(true);
    expect(segredosBatem("abd", "abc")).toBe(false);
    expect(segredosBatem("ab", "abc")).toBe(false);
  });
  it("segredo esperado vazio nunca bate", () => {
    expect(segredosBatem("", "")).toBe(false);
  });
});
