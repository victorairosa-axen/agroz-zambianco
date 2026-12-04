import { describe, expect, it } from "vitest";
import {
  alternarOrdem,
  escreverPaginacao,
  faixaDaPagina,
  intervaloDaPagina,
  lerPaginacao,
  paginasVisiveis,
  totalPaginas,
} from "./logicaPaginacao";

describe("totalPaginas e faixaDaPagina", () => {
  it("conta as páginas, com mínimo de 1", () => {
    expect(totalPaginas(0, 25)).toBe(1);
    expect(totalPaginas(25, 25)).toBe(1);
    expect(totalPaginas(26, 25)).toBe(2);
    expect(totalPaginas(143, 10)).toBe(15);
  });
  it('"x–y de N" respeita a última página e a tabela vazia', () => {
    expect(faixaDaPagina(1, 25, 143)).toEqual({ de: 1, ate: 25 });
    expect(faixaDaPagina(6, 25, 143)).toEqual({ de: 126, ate: 143 });
    expect(faixaDaPagina(99, 25, 143)).toEqual({ de: 126, ate: 143 });
    expect(faixaDaPagina(1, 25, 0)).toEqual({ de: 0, ate: 0 });
  });
  it("intervalo do .range() é 0-based e inclusivo", () => {
    expect(intervaloDaPagina(1, 25)).toEqual([0, 24]);
    expect(intervaloDaPagina(3, 10)).toEqual([20, 29]);
    expect(intervaloDaPagina(0, 10)).toEqual([0, 9]);
  });
});

describe("paginasVisiveis", () => {
  it("poucas páginas: todas", () => {
    expect(paginasVisiveis(1, 1)).toEqual([1]);
    expect(paginasVisiveis(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });
  it("muitas páginas: primeira, vizinhas da atual, última e reticências", () => {
    expect(paginasVisiveis(1, 20)).toEqual([1, 2, "reticencias", 20]);
    expect(paginasVisiveis(10, 20)).toEqual([1, "reticencias", 9, 10, 11, "reticencias", 20]);
    expect(paginasVisiveis(20, 20)).toEqual([1, "reticencias", 19, 20]);
  });
  it("reticência nunca esconde uma página só", () => {
    expect(paginasVisiveis(4, 20)).toEqual([1, 2, 3, 4, 5, "reticencias", 20]);
    expect(paginasVisiveis(17, 20)).toEqual([1, "reticencias", 16, 17, 18, 19, 20]);
  });
});

describe("URL", () => {
  const padrao = {
    ordem: { coluna: "vencimento", asc: false },
    colunas: ["vencimento", "valor_cents"],
  };

  it("lê página, tamanho e ordem, com padrões para valores inválidos", () => {
    expect(
      lerPaginacao(new URLSearchParams("pagina=3&tam=10&ordem=valor_cents.asc"), padrao),
    ).toEqual({ pagina: 3, tamanho: 10, ordem: { coluna: "valor_cents", asc: true } });
    expect(lerPaginacao(new URLSearchParams("pagina=-1&tam=7&ordem=senha.asc"), padrao)).toEqual({
      pagina: 1,
      tamanho: 25,
      ordem: { coluna: "vencimento", asc: false },
    });
    expect(lerPaginacao(new URLSearchParams("ordem=valor_cents.lado"), padrao).ordem).toEqual(
      padrao.ordem,
    );
  });

  it("escreve preservando filtros e volta à página 1 ao trocar tamanho ou ordem", () => {
    const base = new URLSearchParams("status=paga&pagina=4");
    expect(escreverPaginacao(base, { pagina: 5 }, padrao).toString()).toBe("status=paga&pagina=5");
    expect(escreverPaginacao(base, { tamanho: 50 }, padrao).toString()).toBe("status=paga&tam=50");
    expect(
      escreverPaginacao(base, { ordem: { coluna: "valor_cents", asc: true } }, padrao).toString(),
    ).toBe("status=paga&ordem=valor_cents.asc");
  });

  it("valores padrão saem da URL", () => {
    const base = new URLSearchParams("pagina=2&tam=10&ordem=valor_cents.asc");
    expect(escreverPaginacao(base, { pagina: 1 }, padrao).has("pagina")).toBe(false);
    expect(escreverPaginacao(base, { tamanho: 25 }, padrao).has("tam")).toBe(false);
    expect(escreverPaginacao(base, { ordem: padrao.ordem }, padrao).has("ordem")).toBe(false);
  });

  it("alternarOrdem inverte a mesma coluna e começa a nova no sentido padrão", () => {
    expect(alternarOrdem({ coluna: "a", asc: false }, "a")).toEqual({ coluna: "a", asc: true });
    expect(alternarOrdem({ coluna: "a", asc: true }, "b")).toEqual({ coluna: "b", asc: false });
    expect(alternarOrdem({ coluna: "a", asc: true }, "b", true)).toEqual({
      coluna: "b",
      asc: true,
    });
  });
});
