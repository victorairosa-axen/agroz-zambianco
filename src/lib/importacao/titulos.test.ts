import { describe, it, expect } from "vitest";
import { classificarTitulo } from "./titulos";

describe("classificarTitulo", () => {
  it("Cancelado não vira quitado e preserva valores sem regra pago+pendente", () => {
    const r = classificarTitulo({ valor_titulo: 1000, pago: 0, pendente: 0, status: "Cancelado" });
    expect(r.situacao).toBe("cancelado");
    expect(r.valor_pago).toBe(0);
    expect(r.valor_pendente).toBe(0);
    expect(r.erros).toEqual([]);
    expect(r.avisos.some((a) => a.includes("Pago + pendente"))).toBe(false);
  });
  it("Cancelado com pendente informado mantém o valor da origem", () => {
    const r = classificarTitulo({ valor_titulo: 1000, pago: 200, pendente: 300, status: "CANCELADO" });
    expect(r).toMatchObject({ situacao: "cancelado", valor_pago: 200, valor_pendente: 300 });
  });
  it("Baixado sem valores vira quitado", () => {
    expect(classificarTitulo({ valor_titulo: 500, pago: null, pendente: null, status: "Baixado" }).situacao).toBe("quitado");
  });
  it("Em andamento com saldo parcial vira parcial", () => {
    expect(classificarTitulo({ valor_titulo: 500, pago: 100, pendente: 400, status: "Em andamento" }).situacao).toBe("parcial");
  });
  it("Em andamento sem pagamento vira pendente", () => {
    expect(classificarTitulo({ valor_titulo: 500, pago: 0, pendente: 500, status: "Em andamento" }).situacao).toBe("pendente");
  });
});
