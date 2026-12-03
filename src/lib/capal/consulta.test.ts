import { describe, expect, it } from "vitest";
import {
  buscaSegura,
  cruzarRomaneios,
  hojeBrasil,
  janelaDaSafra,
  listaMatriculas,
  resumirExtrato,
  ultimaPosicao,
} from "./consulta";

// valores de exemplo, não são da CAPAL
const l = (
  data: string,
  seq: number,
  tipo: string,
  valor: number,
  saldo: number | null,
  conta = "capal-1",
) => ({
  conta_id: conta,
  data,
  ref_externa: `capal|${conta.slice(6)}|${data}|${seq}`,
  tipo,
  valor,
  saldo_informado: saldo,
});

describe("resumirExtrato", () => {
  it("soma entradas e saídas e confere o saldo informado em ordem", () => {
    const [r] = resumirExtrato([
      l("2026-11-03", 2, "entrada", 10, 60),
      l("2026-11-03", 1, "saida", 50, 50),
    ]);
    expect(r).toEqual({
      matricula: "1",
      lancamentos: 2,
      entradas: 10,
      saidas: 50,
      saldo_inicial: 100,
      saldo_final: 60,
      saldo_confere: true,
    });
  });

  it("acusa saldo que não fecha e separa por matrícula", () => {
    const rs = resumirExtrato([
      l("2026-11-03", 1, "saida", 50, 50),
      l("2026-11-04", 1, "saida", 5, 40),
      l("2026-11-04", 1, "entrada", 1, null, "capal-2"),
    ]);
    expect(rs.find((r) => r.matricula === "1")!.saldo_confere).toBe(false);
    expect(rs.find((r) => r.matricula === "2")!.saldo_confere).toBeNull();
  });
});

describe("ultimaPosicao", () => {
  it("fica com o dia mais recente de cada matrícula", () => {
    const r = ultimaPosicao([
      { matricula: "1", data_referencia: "2026-12-01", v: 1 },
      { matricula: "1", data_referencia: "2026-12-02", v: 2 },
      { matricula: "1", data_referencia: "2026-12-02", v: 3 },
      { matricula: "2", data_referencia: "2026-11-30", v: 4 },
    ]);
    expect(r.map((x) => x.v)).toEqual([2, 3, 4]);
  });
});

describe("cruzarRomaneios", () => {
  it("encontra pelo número sem zeros à esquerda e marca peso diferente", () => {
    const { linhas, so_na_coleta } = cruzarRomaneios(
      [
        { numero: "00077", quantidade: 1000 },
        { numero: "78", quantidade: 900 },
        { numero: "79", quantidade: 800 },
      ],
      [
        { romaneio: "77", peso_liquido: 1000.5 },
        { romaneio: "078", peso_liquido: 880 },
        { romaneio: "90", peso_liquido: 1 },
      ],
    );
    expect(linhas.map((x) => x.cruzamento)).toEqual(["encontrado", "peso_difere", "so_capal"]);
    expect(linhas[1]!.diferenca_kg).toBe(20);
    expect(so_na_coleta).toBe(1);
  });
});

describe("apoio", () => {
  it("janela da safra pela Coleta ou pelos anos", () => {
    expect(
      janelaDaSafra(["2026-03-10", "2026-02-01"], { ano_inicio: 2025, ano_fim: 2026 }),
    ).toEqual({
      inicio: "2026-01-02",
      fim: "2026-04-09",
    });
    expect(janelaDaSafra([], { ano_inicio: 2026, ano_fim: null })).toEqual({
      inicio: "2026-01-01",
      fim: "2026-12-31",
    });
    expect(janelaDaSafra([], { ano_inicio: null, ano_fim: null })).toBeNull();
  });

  it("hoje em Brasília, busca e matrículas seguras", () => {
    expect(hojeBrasil(new Date("2026-12-02T02:00:00Z"))).toBe("2026-12-01");
    expect(buscaSegura("a,b(c)%_")).toBe("a b c");
    expect(listaMatriculas("1, 2a,3")).toEqual(["1", "3"]);
  });
});
