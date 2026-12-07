import { describe, expect, it } from "vitest";
import { criarTravaDeEnvio } from "./chaveEnvio";

describe("trava de envio idempotente", () => {
  it("bloqueia chave concorrente e repetida após sucesso", () => {
    const trava = criarTravaDeEnvio();
    expect(trava.reservar("a")).toBe(true);
    expect(trava.reservar("a")).toBe(false);
    trava.concluir("a");
    expect(trava.reservar("a")).toBe(false);
  });

  it("mantém a chave consumida quando o resultado fica incerto", () => {
    const trava = criarTravaDeEnvio();
    expect(trava.reservar("a")).toBe(true);
    trava.concluir("a");
    expect(trava.reservar("a")).toBe(false);
  });
});
