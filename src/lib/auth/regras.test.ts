import { describe, expect, it } from "vitest";
import { caminhoLiteral, caminhoNormalizado, rotaExigeLogin, segredosBatem } from "./regras";

describe("rotaExigeLogin", () => {
  it("exige login em toda rota /api", () => {
    expect(rotaExigeLogin("/api/financeiro/fluxo/dados")).toBe(true);
    expect(rotaExigeLogin("/api/usuarios")).toBe(true);
    expect(rotaExigeLogin("/api/capal/contas")).toBe(true);
    expect(rotaExigeLogin("/api/capal/sincronizar/extra")).toBe(true);
    expect(rotaExigeLogin("/api")).toBe(true);
    expect(rotaExigeLogin("/api/")).toBe(true);
    // referência do autocompletar da grade de aplicações: mesmo controle das outras de produção
    expect(rotaExigeLogin("/api/producao/aplicacoes/referencias")).toBe(true);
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

describe("53 casos da 2ª passada do ZamRev (rotas-2a-passada.txt, seção G)", () => {
  // [método, caminho como chega, exige login?]
  const casos: [string, string, boolean][] = [
    ["GET", "/api/usuarios", true],
    ["GET", "/API/usuarios", true],
    ["GET", "/Api/Usuarios", true],
    ["GET", "/API/financeiro/fluxo/dados", true],
    ["DELETE", "/API/fazendas/00000000-0000-0000-0000-000000000000", true],
    ["GET", "/API/capal/status", true],
    ["GET", "//api//usuarios", true],
    ["GET", "//api/usuarios", true],
    ["GET", "/api//usuarios", true],
    ["GET", "/api/usuarios/", true],
    ["GET", "/%61pi/usuarios", true],
    ["GET", "/api/%75suarios", true],
    ["GET", "/api%2Fusuarios", true],
    ["GET", "/%2561pi/usuarios", true],
    ["GET", "/x/../api/usuarios", true],
    ["GET", "/x/%2e%2e/api/usuarios", true],
    ["GET", "/api\\usuarios", true],
    ["GET", "\\api\\usuarios", true],
    ["GET", "/api/usuarios/..%2f..%2fx", true],
    ["GET", "/api/usuarios/..%252f..%252fx", true],
    ["GET", "/api/usuarios/..%5c..%5cx", true],
    ["GET", "/api/usuarios/%2e%2e%2f%2e%2e%2fx", true],
    ["PATCH", "/api/usuarios/..%2f..%2fx", true],
    ["DELETE", "/api/usuarios/..%2f..%2fx", true],
    ["DELETE", "/api/usuarios/..%2fcapal%2fcoletor%2fx", true],
    ["PATCH", "/api/usuarios/..%2fcapal%2fcoletor%2fx", true],
    ["DELETE", "/api/fazendas/..%2fcapal%2fcoletor%2fx", true],
    ["PATCH", "/api/fazendas/..%2fcapal%2fcoletor%2fx", true],
    ["DELETE", "/api/fazendas/..%252fcapal%252fcoletor%252fx", true],
    ["DELETE", "/api/fazendas/..%5ccapal%5ccoletor%5cx", true],
    ["DELETE", "/api/frota/abastecimentos/..%2f..%2fcapal%2fcoletor%2fx", true],
    ["GET", "/api/producao/safras/..%2f..%2f..%2f..%2fz/dados", true],
    ["GET", "/api/capal/coletor/..%2fstatus", true],
    ["GET", "/api/capal/coletor/..%2fcontas", true],
    ["GET", "/api/capal/coletor/../contas", true],
    ["GET", "/api/capal/coletor/%2e%2e/contas", true],
    ["GET", "/api/capal/contas", true],
    ["GET", "/api/capal/status", true],
    ["POST", "/api/capal/SINCRONIZAR", true],
    ["POST", "/api/capal/sincronizar%20", true],
    ["POST", "/api/capal/sincronizar/", false],
    ["POST", "/api/capal/sincronizar", false],
    ["GET", "/api/capal/coletor/contas", false],
    ["POST", "/api/capal/coletor/teste", false],
    ["POST", "/api/nfe/sincronizar", false],
    ["HEAD", "/api/usuarios", true],
    ["OPTIONS", "/api/usuarios", true],
    ["POST", "/x", true],
    ["POST", "/login", true],
    ["GET", "/login", false],
    ["GET", "/", false],
    ["POST", "/_serverFn/abc", true],
    ["GET", "/_serverFn/abc", false],
  ];

  it.each(casos)("%s %s → exige login: %s", (metodo, caminho, esperado) => {
    expect(rotaExigeLogin(caminho, metodo)).toBe(esperado);
  });

  it("R1: '..' codificado dentro do parâmetro não sai de /api nem vira rota de coletor", () => {
    for (const c of [
      "/api/usuarios/..%2f..%2fx",
      "/api/fazendas/..%2fcapal%2fcoletor%2fx",
      "/api/fazendas/..%252fcapal%252fcoletor%252fx",
      "/api/fazendas/..%5ccapal%5ccoletor%5cx",
      "/api/frota/abastecimentos/..%2f..%2fcapal%2fcoletor%2fx",
      "/api/producao/safras/..%2f..%2f..%2f..%2fz/dados",
      "/api/capal/sincronizar/..%2f..%2fcapal%2fsincronizar",
    ])
      for (const m of ["GET", "POST", "PATCH", "DELETE"]) expect(rotaExigeLogin(c, m)).toBe(true);
  });

  it("exceção dos coletores só no caminho literal (nem maiúscula, nem espaço, nem codificado)", () => {
    expect(rotaExigeLogin("/api/capal/sincronizar", "POST")).toBe(false);
    expect(rotaExigeLogin("/api/capal/coletor/contas", "GET")).toBe(false);
    expect(rotaExigeLogin("/api/capal/SINCRONIZAR", "POST")).toBe(true);
    expect(rotaExigeLogin("/api/capal/sincronizar%20", "POST")).toBe(true);
    expect(rotaExigeLogin("/api/capal/%63oletor/contas", "GET")).toBe(true);
    expect(rotaExigeLogin("/api//capal/sincronizar", "POST")).toBe(true);
  });

  it("caminhoLiteral", () => {
    expect(caminhoLiteral("/api/usuarios/abc")).toBe("/api/usuarios/abc");
    expect(caminhoLiteral("/api/usuarios/abc/")).toBe("/api/usuarios/abc");
    expect(caminhoLiteral("/api/fazendas/..%2f..%2fusuarios%2fx")).toBeNull();
    expect(caminhoLiteral("/api/fazendas/../usuarios/x")).toBeNull();
    expect(caminhoLiteral("/API/usuarios/x")).toBeNull();
  });
});
