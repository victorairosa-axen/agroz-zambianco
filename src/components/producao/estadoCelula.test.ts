import { describe, expect, it } from "vitest";
import { marcarCelula, resultadoGravacao, type MapaCelulas } from "./estadoCelula";

describe("estado de gravação por célula", () => {
  it("salvando → salvo → some", () => {
    let m: MapaCelulas = {};
    m = marcarCelula(m, "g1:area_ha", { tipo: "inicio", vez: 1 });
    expect(m["g1:area_ha"]).toEqual({ estado: "salvando", vez: 1 });
    m = marcarCelula(m, "g1:area_ha", { tipo: "ok", vez: 1 });
    expect(m["g1:area_ha"]?.estado).toBe("salvo");
    m = marcarCelula(m, "g1:area_ha", { tipo: "apagar", vez: 1 });
    expect(m).toEqual({});
  });

  it("falha fica à vista até a próxima gravação da célula", () => {
    let m: MapaCelulas = marcarCelula({}, "c", { tipo: "inicio", vez: 1 });
    m = marcarCelula(m, "c", { tipo: "falha", vez: 1 });
    expect(m["c"]?.estado).toBe("erro");
    expect(marcarCelula(m, "c", { tipo: "apagar", vez: 1 })).toBe(m);
    m = marcarCelula(m, "c", { tipo: "inicio", vez: 2 });
    expect(m["c"]?.estado).toBe("salvando");
  });

  it("a resposta de uma gravação antiga não mexe na mais nova", () => {
    let m: MapaCelulas = marcarCelula({}, "c", { tipo: "inicio", vez: 1 });
    m = marcarCelula(m, "c", { tipo: "inicio", vez: 2 });
    const depois = marcarCelula(m, "c", { tipo: "ok", vez: 1 });
    expect(depois).toBe(m);
    expect(depois["c"]).toEqual({ estado: "salvando", vez: 2 });
    expect(marcarCelula(m, "c", { tipo: "apagar", vez: 1 })).toBe(m);
  });

  it("células diferentes não se misturam", () => {
    let m: MapaCelulas = marcarCelula({}, "a", { tipo: "inicio", vez: 1 });
    m = marcarCelula(m, "b", { tipo: "inicio", vez: 2 });
    m = marcarCelula(m, "a", { tipo: "ok", vez: 1 });
    expect(m["a"]?.estado).toBe("salvo");
    expect(m["b"]?.estado).toBe("salvando");
  });

  it("só false conta como falha", () => {
    expect(resultadoGravacao(false)).toBe("falha");
    expect(resultadoGravacao(undefined)).toBe("ok");
    expect(resultadoGravacao(true)).toBe("ok");
  });
});
