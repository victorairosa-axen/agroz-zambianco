import { describe, expect, it } from "vitest";
import {
  PRESSAO_INICIAL,
  TOLERANCIA_MOVIMENTO,
  cliqueNavega,
  reduzirPressao,
  type EventoPressao,
} from "./pressao";

const rodar = (...eventos: EventoPressao[]) => eventos.reduce(reduzirPressao, PRESSAO_INICIAL);

describe("segurar para ver o nome (barra de baixo e KPI)", () => {
  it("toque curto navega e não abre balão", () => {
    const e = rodar({ tipo: "apertar", x: 10, y: 10 }, { tipo: "soltar" });
    expect(e.balao).toBe(false);
    expect(cliqueNavega(e)).toBe(true);
  });

  it("segurar ~400 ms abre o balão e o clique seguinte não navega", () => {
    const segurando = rodar({ tipo: "apertar", x: 10, y: 10 }, { tipo: "tempo" });
    expect(segurando.fase).toBe("segurando");
    expect(segurando.balao).toBe(true);

    const solto = reduzirPressao(segurando, { tipo: "soltar" });
    expect(solto.balao).toBe(true);
    expect(cliqueNavega(solto)).toBe(false);

    // o clique engolido libera o próximo toque
    const depois = reduzirPressao(solto, { tipo: "clique" });
    expect(cliqueNavega(depois)).toBe(true);
    // e o balão some sozinho
    expect(reduzirPressao(depois, { tipo: "esconder" }).balao).toBe(false);
  });

  it("arrastar o dedo (rolar a barra) cancela o segurar", () => {
    const andou = rodar(
      { tipo: "apertar", x: 10, y: 10 },
      { tipo: "mover", x: 10 + TOLERANCIA_MOVIMENTO + 1, y: 10 },
      { tipo: "tempo" },
    );
    expect(andou.fase).toBe("parado");
    expect(andou.balao).toBe(false);
  });

  it("tremida pequena do dedo não cancela", () => {
    const e = rodar(
      { tipo: "apertar", x: 10, y: 10 },
      { tipo: "mover", x: 13, y: 12 },
      { tipo: "tempo" },
    );
    expect(e.fase).toBe("segurando");
  });

  it("toque novo depois de um segurar volta a navegar", () => {
    const e = rodar(
      { tipo: "apertar", x: 0, y: 0 },
      { tipo: "tempo" },
      { tipo: "soltar" },
      { tipo: "apertar", x: 0, y: 0 },
      { tipo: "soltar" },
    );
    expect(cliqueNavega(e)).toBe(true);
  });

  it("cancelamento do sistema (pointercancel) não navega nem deixa balão", () => {
    const e = rodar({ tipo: "apertar", x: 0, y: 0 }, { tipo: "tempo" }, { tipo: "cancelar" });
    expect(e.fase).toBe("parado");
    expect(e.balao).toBe(false);
    expect(cliqueNavega(e)).toBe(true);
  });

  it("mouse em cima mostra o balão; ao sair, esconde; o tempo não esconde enquanto está em cima", () => {
    const dentro = rodar({ tipo: "entrar" });
    expect(dentro.balao).toBe(true);
    expect(reduzirPressao(dentro, { tipo: "esconder" }).balao).toBe(true);
    expect(reduzirPressao(dentro, { tipo: "sair" }).balao).toBe(false);
    // clique com mouse navega normalmente
    const clique = reduzirPressao(
      reduzirPressao(reduzirPressao(dentro, { tipo: "apertar", x: 0, y: 0 }), { tipo: "soltar" }),
      { tipo: "clique" },
    );
    expect(cliqueNavega(clique)).toBe(true);
  });
});
