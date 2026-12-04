import { describe, expect, it } from "vitest";
import {
  acumular,
  nivelDeAlerta,
  normalizarEvolucao,
  participacoes,
  resumoDoMes,
  tomDoAlerta,
  variacaoDoGasto,
} from "./logica";

const EVO = normalizarEvolucao([
  { mes: "3", orcado: "300", gasto: "0" },
  { mes: 1, orcado: 100, gasto: 80 },
  { mes: 2, orcado: 200, gasto: 260 },
]);

describe("dashboard: lógica de apresentação", () => {
  it("normaliza texto em número e ordena por mês", () => {
    expect(EVO.map((m) => m.mes)).toEqual([1, 2, 3]);
    expect(EVO[2]).toEqual({ mes: 3, orcado: 300, gasto: 0 });
    expect(normalizarEvolucao(undefined)).toEqual([]);
    expect(normalizarEvolucao([{ mes: 13, orcado: 1, gasto: 1 }])).toEqual([]);
  });

  it("acumula", () => {
    expect(acumular([1, 2, 3])).toEqual([1, 3, 6]);
  });

  it("resume o mês com o acumulado até ele", () => {
    expect(resumoDoMes(EVO, 2)).toEqual({
      mes: 2,
      orcado: 200,
      gasto: 260,
      diferenca: -60,
      orcadoAcumulado: 300,
      gastoAcumulado: 340,
      diferencaAcumulada: -40,
    });
    expect(resumoDoMes(EVO, 7)).toBeNull();
  });

  it("variação do gasto: último mês com gasto contra o anterior", () => {
    expect(variacaoDoGasto(EVO)).toEqual({ texto: "+225,0% em Fev vs. Jan", bom: false });
    expect(
      variacaoDoGasto(
        normalizarEvolucao([
          { mes: 1, orcado: 0, gasto: 200 },
          { mes: 2, orcado: 0, gasto: 150 },
        ]),
      ),
    ).toEqual({ texto: "−25,0% em Fev vs. Jan", bom: true });
    expect(variacaoDoGasto(EVO.slice(0, 1))).toBeNull();
  });

  it("nível de alerta e sua cor", () => {
    expect(nivelDeAlerta(50, 200)).toBe(25);
    expect(nivelDeAlerta(50, 0)).toBeNull();
    expect(tomDoAlerta(null)).toBe("accent");
    expect(tomDoAlerta(79.9)).toBe("accent");
    expect(tomDoAlerta(80)).toBe("warn");
    expect(tomDoAlerta(100)).toBe("warn");
    expect(tomDoAlerta(100.1)).toBe("error");
  });

  it("participações somam 100 e ignoram negativos", () => {
    expect(participacoes([1, 3, -2])).toEqual([25, 75, 0]);
    expect(participacoes([0, 0])).toEqual([0, 0]);
  });
});
