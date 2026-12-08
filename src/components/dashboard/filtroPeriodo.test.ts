import { describe, expect, it } from "vitest";
import {
  chaveResumoDashboard,
  filtroPeriodoInicial,
  reduzirFiltroPeriodoDashboard,
} from "./filtroPeriodo";

describe("filtro de período do Dashboard", () => {
  it("inicia com o ano-calendário inteiro da data atual", () => {
    const filtro = filtroPeriodoInicial(new Date(2026, 5, 18));

    expect(filtro).toEqual({
      aplicado: { inicio: "2026-01-01", fim: "2026-12-31" },
      rascunho: { inicio: "2026-01-01", fim: "2026-12-31" },
    });
  });

  it("mantém a chave da consulta ao editar datas e só a troca ao aplicar", () => {
    const inicial = filtroPeriodoInicial(new Date(2026, 5, 18));
    const chaveOriginal = chaveResumoDashboard(inicial.aplicado);
    const editado = reduzirFiltroPeriodoDashboard(inicial, {
      tipo: "editar",
      campo: "inicio",
      valor: "2026-03-10",
    });

    expect(editado.rascunho.inicio).toBe("2026-03-10");
    expect(chaveResumoDashboard(editado.aplicado)).toBe(chaveOriginal);

    const aplicado = reduzirFiltroPeriodoDashboard(editado, { tipo: "aplicar" });
    expect(chaveResumoDashboard(aplicado.aplicado)).toBe(
      "/dashboard/resumo-real?inicio=2026-03-10&fim=2026-12-31",
    );
  });

  it("definir troca as duas datas do rascunho e só muda a consulta ao aplicar", () => {
    const inicial = filtroPeriodoInicial(new Date(2026, 5, 18));
    const definido = reduzirFiltroPeriodoDashboard(inicial, {
      tipo: "definir",
      periodo: { inicio: "2026-06-01", fim: "2026-06-30" },
    });

    expect(definido.rascunho).toEqual({ inicio: "2026-06-01", fim: "2026-06-30" });
    expect(definido.aplicado).toEqual(inicial.aplicado);
    expect(
      chaveResumoDashboard(reduzirFiltroPeriodoDashboard(definido, { tipo: "aplicar" }).aplicado),
    ).toBe("/dashboard/resumo-real?inicio=2026-06-01&fim=2026-06-30");
  });

  it("não aplica um intervalo incompleto ou invertido", () => {
    const inicial = filtroPeriodoInicial(new Date(2026, 5, 18));
    const invertido = reduzirFiltroPeriodoDashboard(inicial, {
      tipo: "editar",
      campo: "inicio",
      valor: "2027-01-01",
    });

    expect(reduzirFiltroPeriodoDashboard(invertido, { tipo: "aplicar" })).toBe(invertido);
  });
});
