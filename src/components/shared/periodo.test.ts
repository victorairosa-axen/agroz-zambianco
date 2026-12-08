import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FiltroPeriodo } from "./FiltroPeriodo";
import {
  andarAno,
  andarMes,
  estadoDoIntervalo,
  estadoInicial,
  intervaloDoEstado,
  intervaloDoMes,
  podeAndarMes,
  resumoPeriodo,
  rotuloMes,
  trocarModo,
} from "./periodo";

const HOJE = "2026-12-08";

describe("período: intervalos de cada modo", () => {
  it("Mês vai do dia 1 ao último dia (inclusive fevereiro e bissexto)", () => {
    expect(intervaloDoMes({ ano: 2026, mes: 2 })).toEqual({
      inicio: "2026-02-01",
      fim: "2026-02-28",
    });
    expect(intervaloDoMes({ ano: 2028, mes: 2 }).fim).toBe("2028-02-29");
    expect(intervaloDoMes({ ano: 2026, mes: 12 }).fim).toBe("2026-12-31");
  });

  it("30 dias, Ano, Escolher datas e Tudo", () => {
    const e = estadoInicial("mes", HOJE);
    expect(intervaloDoEstado({ ...e, modo: "30d" }, HOJE)).toEqual({
      inicio: "2026-11-08",
      fim: HOJE,
    });
    expect(intervaloDoEstado({ ...e, modo: "ano", ano: 2025 }, HOJE)).toEqual({
      inicio: "2025-01-01",
      fim: "2025-12-31",
    });
    const livre = { inicio: "2026-03-10", fim: "2026-04-02" };
    expect(intervaloDoEstado({ ...e, modo: "livre", livre }, HOJE)).toEqual(livre);
    expect(intervaloDoEstado({ ...e, modo: "tudo" }, HOJE)).toBeNull();
    expect(resumoPeriodo(null)).toBe("Todo o período");
    expect(resumoPeriodo(livre)).toBe("10/03/2026 a 02/04/2026");
  });

  it("estado inicial começa no mês de hoje", () => {
    const e = estadoInicial("mes", HOJE);
    expect(e.mes).toEqual({ ano: 2026, mes: 12 });
    expect(rotuloMes(e.mes)).toBe("Dez 2026");
  });
});

describe("período: ‹ › de mês e ano", () => {
  it("vira o ano nos dois sentidos", () => {
    expect(andarMes({ ano: 2026, mes: 12 }, 1)).toEqual({ ano: 2027, mes: 1 });
    expect(andarMes({ ano: 2026, mes: 1 }, -1)).toEqual({ ano: 2025, mes: 12 });
  });

  it("para nos limites da tela", () => {
    const limites = { min: { ano: 2026, mes: 1 }, max: { ano: 2026, mes: 12 } };
    expect(andarMes({ ano: 2026, mes: 12 }, 1, limites)).toEqual({ ano: 2026, mes: 12 });
    expect(podeAndarMes({ ano: 2026, mes: 12 }, 1, limites)).toBe(false);
    expect(podeAndarMes({ ano: 2026, mes: 1 }, -1, limites)).toBe(false);
    expect(podeAndarMes({ ano: 2026, mes: 6 }, -1, limites)).toBe(true);
    expect(andarAno(2026, 1, { max: 2026 })).toBe(2026);
    expect(andarAno(2026, -1, { min: 2021 })).toBe(2025);
  });

  it("Mês ↔ Ano leva o ano junto", () => {
    const e = { ...estadoInicial("mes", HOJE), mes: { ano: 2025, mes: 4 } };
    const ano = trocarModo(e, "ano");
    expect(ano.ano).toBe(2025);
    const deVolta = trocarModo({ ...ano, ano: 2024 }, "mes");
    expect(deVolta.mes).toEqual({ ano: 2024, mes: 4 });
  });
});

describe("período: descobrir o modo de um intervalo existente (Dashboard)", () => {
  it("ano-calendário, mês inteiro, 30 dias e datas livres", () => {
    expect(estadoDoIntervalo({ inicio: "2026-01-01", fim: "2026-12-31" }, HOJE)).toMatchObject({
      modo: "ano",
      ano: 2026,
    });
    expect(estadoDoIntervalo({ inicio: "2026-02-01", fim: "2026-02-28" }, HOJE)).toMatchObject({
      modo: "mes",
      mes: { ano: 2026, mes: 2 },
    });
    expect(estadoDoIntervalo({ inicio: "2026-11-08", fim: HOJE }, HOJE).modo).toBe("30d");
    const livre = estadoDoIntervalo({ inicio: "2026-03-10", fim: "2026-04-02" }, HOJE);
    expect(livre.modo).toBe("livre");
    expect(livre.livre).toEqual({ inicio: "2026-03-10", fim: "2026-04-02" });
  });
});

describe("FiltroPeriodo (componente)", () => {
  const render = (props: Parameters<typeof FiltroPeriodo>[0]) =>
    renderToStaticMarkup(createElement(FiltroPeriodo, props));

  it("mostra as quatro pílulas com a ativa marcada e o ‹ mês ›", () => {
    const html = render({ valor: estadoInicial("mes", HOJE), aoMudar: () => {}, hoje: HOJE });
    for (const r of ["Mês", "30 dias", "Ano", "Escolher datas"]) expect(html).toContain(r);
    expect(html).toMatch(/aria-pressed="true"[^>]*>.*?Mês/);
    expect(html).toContain('aria-label="Mês anterior"');
    expect(html).toContain('aria-label="Próximo mês"');
    expect(html).toContain("Dez 2026");
  });

  it("tela só de mês: sem pílulas, com o seletor travado no limite", () => {
    const html = render({
      valor: estadoInicial("mes", HOJE),
      aoMudar: () => {},
      modos: ["mes"],
      limitesMes: { max: { ano: 2026, mes: 12 } },
    });
    expect(html).not.toContain("30 dias");
    expect(html).toMatch(/aria-label="Próximo mês" disabled=""/);
  });

  it("Escolher datas mostra os dois campos e o resumo do período", () => {
    const valor = {
      ...estadoInicial("livre", HOJE),
      livre: { inicio: "2026-03-10", fim: "2026-04-02" },
    };
    const html = render({ valor, aoMudar: () => {}, mostrarResumo: true, hoje: HOJE });
    expect(html).toContain('value="2026-03-10"');
    expect(html).toContain('value="2026-04-02"');
    expect(html).toContain("10/03/2026 a 02/04/2026");
    expect(html).not.toContain("Mês anterior");
  });
});
