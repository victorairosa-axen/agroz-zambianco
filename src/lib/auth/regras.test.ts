import { describe, expect, it } from "vitest";
import { caminhoNormalizado, rotaExigeLogin, segredosBatem } from "./regras";

describe("rotaExigeLogin", () => {
  it("exige login em toda rota /api", () => {
    expect(rotaExigeLogin("/api/financeiro/fluxo/dados")).toBe(true);
    expect(rotaExigeLogin("/api/usuarios")).toBe(true);
    expect(rotaExigeLogin("/api/capal/contas")).toBe(true);
    expect(rotaExigeLogin("/api/capal/sincronizar/extra")).toBe(true);
    expect(rotaExigeLogin("/api")).toBe(true);
    expect(rotaExigeLogin("/api/")).toBe(true);
  });
  it("libera só as rotas de ingestão dos coletores, que têm token próprio", () => {
    expect(rotaExigeLogin("/api/nfe/sincronizar", "POST")).toBe(false);
    expect(rotaExigeLogin("/api/capal/sincronizar", "POST")).toBe(false);
    expect(rotaExigeLogin("/api/capal/coletor/contas")).toBe(false);
    expect(rotaExigeLogin("/api/capal/sincronizar/")).toBe(false);
  });
  it("não se aplica à leitura de páginas e arquivos", () => {
    expect(rotaExigeLogin("/financeiro")).toBe(false);
    expect(rotaExigeLogin("/login")).toBe(false);
    expect(rotaExigeLogin("/assets/index-abc.js", "HEAD")).toBe(false);
  });

  // Casos do teste do ZamRev (2026-12-03): o roteador não diferencia maiúsculas.
  it("maiúsculas não contornam o login", () => {
    expect(rotaExigeLogin("/API/financeiro/fluxo/dados")).toBe(true);
    expect(rotaExigeLogin("/API/usuarios")).toBe(true);
    expect(rotaExigeLogin("/Api/fazendas/1", "DELETE")).toBe(true);
    expect(rotaExigeLogin("/aPi/capal/status")).toBe(true);
    expect(rotaExigeLogin("/API/CAPAL/CONTAS")).toBe(true);
  });
  it("codificação, barras duplas, barra invertida e .. não contornam o login", () => {
    expect(rotaExigeLogin("/%61pi/usuarios")).toBe(true);
    expect(rotaExigeLogin("/api%2Fusuarios")).toBe(true);
    expect(rotaExigeLogin("/%2561pi/usuarios")).toBe(true);
    expect(rotaExigeLogin("//api//usuarios")).toBe(true);
    expect(rotaExigeLogin("/x/../api/usuarios")).toBe(true);
    expect(rotaExigeLogin("/x/%2e%2e/api/usuarios")).toBe(true);
    expect(rotaExigeLogin("\\api\\usuarios")).toBe(true);
    expect(rotaExigeLogin("/api/ usuarios")).toBe(true);
  });
  it("a exceção dos coletores não abre outra rota por ..", () => {
    expect(rotaExigeLogin("/api/capal/coletor/../contas")).toBe(true);
    expect(rotaExigeLogin("/api/capal/coletor/%2e%2e/%2e%2e/usuarios")).toBe(true);
    expect(rotaExigeLogin("/api/nfe/sincronizar/../../usuarios", "POST")).toBe(true);
  });
  it("codificação inválida exige login", () => {
    expect(rotaExigeLogin("/api/%E0%A4%A")).toBe(true);
    expect(rotaExigeLogin("/qualquer/%zz")).toBe(true);
  });
  it("fora de /api, gravar exige login (nega por padrão)", () => {
    expect(rotaExigeLogin("/financeiro", "POST")).toBe(true);
    expect(rotaExigeLogin("/_serverFn/abc", "POST")).toBe(true);
    expect(rotaExigeLogin("/qualquer", "DELETE")).toBe(true);
  });
});

describe("caminhoNormalizado", () => {
  it("decodifica, une barras, resolve .. e põe em minúsculas", () => {
    expect(caminhoNormalizado("/API//Capal/./Contas/")).toBe("/api/capal/contas");
    expect(caminhoNormalizado("/a/b/../../api%2FX")).toBe("/api/x");
    expect(caminhoNormalizado("/../..")).toBe("/");
    expect(caminhoNormalizado("/%zz")).toBeNull();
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
