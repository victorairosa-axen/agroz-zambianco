import { describe, expect, it } from "vitest";
import {
  ultimoVencimento,
  ultimosVencimentos,
  vencimentoParaCopiar,
  type LinhaVencimento,
} from "./vencimentos";

// dados de exemplo: produtos e fornecedores ilustrativos, não são lançamentos reais
const linha = (l: LinhaVencimento): LinhaVencimento => ({
  nome_comercial: "INSETEX",
  empresa: "AGRO EXEMPLO",
  created_at: "2026-11-01T10:00:00Z",
  ...l,
});

describe("ultimosVencimentos", () => {
  it("vale o da data de aplicação mais recente, não o vencimento mais distante", () => {
    const u = ultimosVencimentos([
      linha({ data_aplicacao: "2026-10-01", vencimento: "2027-06-30" }),
      linha({ data_aplicacao: "2026-11-20", vencimento: "2027-04-30" }),
    ]);
    expect(ultimoVencimento(u, "INSETEX", "AGRO EXEMPLO")).toBe("2027-04-30");
  });

  it("no mesmo dia, vale o lançamento mais recente", () => {
    const u = ultimosVencimentos([
      linha({ data_aplicacao: "2026-11-20", vencimento: "2027-04-30" }),
      linha({
        data_aplicacao: "2026-11-20",
        vencimento: "2027-05-30",
        created_at: "2026-11-02T10:00:00Z",
      }),
    ]);
    expect(ultimoVencimento(u, "INSETEX", "AGRO EXEMPLO")).toBe("2027-05-30");
  });

  it("linha sem vencimento não apaga o último conhecido", () => {
    const u = ultimosVencimentos([
      linha({ data_aplicacao: "2026-11-20", vencimento: "2027-04-30" }),
      linha({ data_aplicacao: "2026-12-10", vencimento: null }),
    ]);
    expect(ultimoVencimento(u, "INSETEX", "AGRO EXEMPLO")).toBe("2027-04-30");
  });

  it("linha sem data de aplicação só vale quando não há outra com data", () => {
    const semData = linha({
      data_aplicacao: null,
      vencimento: "2027-01-10",
      created_at: "2026-12-21T10:00:00Z",
    });
    const comData = linha({ data_aplicacao: "2026-11-20", vencimento: "2027-04-30" });
    expect(
      ultimoVencimento(ultimosVencimentos([semData, comData]), "INSETEX", "AGRO EXEMPLO"),
    ).toBe("2027-04-30");
    expect(ultimoVencimento(ultimosVencimentos([semData]), "INSETEX", "AGRO EXEMPLO")).toBe(
      "2027-01-10",
    );
  });

  it("não mistura fornecedores nem produtos", () => {
    const u = ultimosVencimentos([
      linha({ data_aplicacao: "2026-11-20", vencimento: "2027-04-30" }),
      linha({ data_aplicacao: "2026-12-01", vencimento: "2026-12-31", empresa: "OUTRA" }),
    ]);
    expect(ultimoVencimento(u, "INSETEX", "AGRO EXEMPLO")).toBe("2027-04-30");
    expect(ultimoVencimento(u, "INSETEX", "OUTRA")).toBe("2026-12-31");
    expect(ultimoVencimento(u, "INSETEX 720", "AGRO EXEMPLO")).toBeNull();
  });

  it("ignora maiúscula, acento e espaço; sem fornecedor não sugere", () => {
    const u = ultimosVencimentos([
      linha({ empresa: "Agro  Sertão", vencimento: "2027-04-30" }),
      linha({ empresa: null, vencimento: "2027-09-30" }),
    ]);
    expect(ultimoVencimento(u, " insetex ", "AGRO SERTAO")).toBe("2027-04-30");
    expect(ultimoVencimento(u, "INSETEX", null)).toBeNull();
    expect(ultimoVencimento(undefined, "INSETEX", "AGRO SERTAO")).toBeNull();
  });

  it("ano digitado errado não vira sugestão nem passa na frente", () => {
    const u = ultimosVencimentos([
      linha({ data_aplicacao: "2026-11-20", vencimento: "0207-04-30" }),
      linha({ data_aplicacao: "0202-12-21", vencimento: "2027-01-31" }),
      linha({ data_aplicacao: "2026-10-01", vencimento: "2027-04-30" }),
    ]);
    expect(ultimoVencimento(u, "INSETEX", "AGRO EXEMPLO")).toBe("2027-04-30");
  });
});

describe("vencimentoParaCopiar", () => {
  const origem = linha({ data_aplicacao: "2026-10-01", vencimento: "2027-03-30" });
  const ultimos = ultimosVencimentos([
    linha({ data_aplicacao: "2026-11-20", vencimento: "2027-04-30" }),
  ]);

  it("prefere o último da safra de destino", () => {
    expect(vencimentoParaCopiar(origem, ultimos, true)).toBe("2027-04-30");
    expect(vencimentoParaCopiar(origem, ultimos, false)).toBe("2027-04-30");
  });

  it("sem histórico na safra de destino: o da origem só se for da mesma safra", () => {
    const vazio = ultimosVencimentos([]);
    expect(vencimentoParaCopiar(origem, vazio, true)).toBe("2027-03-30");
    expect(vencimentoParaCopiar(origem, vazio, false)).toBeNull();
  });
});
