import { describe, expect, it } from "vitest";
import { categoriaFinanceira, isRecurso, normalizar, TABELAS } from "./frota.server";

/** IPVA, seguro e taxas do veículo (tabela despesas_veiculos). */
describe("despesas-veiculo", () => {
  const base = { maquina_id: "m1", tipo: "ipva", data: "2025-01-15", valor_total: "1795.97" };

  it("é um recurso da frota ligado à tabela nova", () => {
    expect(isRecurso("despesas-veiculo")).toBe(true);
    expect(TABELAS["despesas-veiculo"]).toBe("despesas_veiculos");
  });

  it("usa o valor digitado (não calcula) e arredonda em centavos", () => {
    const out = normalizar("despesas-veiculo", { ...base, valor_total: "1795.974" });
    expect(out["valor_total"]).toBe(1795.97);
    expect(out["tipo"]).toBe("ipva");
  });

  it("guarda só os campos da tabela", () => {
    const out = normalizar("despesas-veiculo", {
      ...base,
      vencimento: "2025-02-10",
      litros: 10,
      gerar_financeiro: false,
    });
    expect(Object.keys(out).sort()).toEqual(
      ["data", "maquina_id", "tipo", "valor_total", "vencimento"].sort(),
    );
  });

  it("vencimento e fornecedor vazios viram nulo", () => {
    const out = normalizar("despesas-veiculo", { ...base, vencimento: "", fornecedor: "" });
    expect(out["vencimento"]).toBeNull();
    expect(out["fornecedor"]).toBeNull();
  });

  it("recusa sem máquina, sem valor, valor negativo ou tipo fora da lista", () => {
    expect(() => normalizar("despesas-veiculo", { ...base, maquina_id: "" })).toThrow(/máquina/);
    expect(() => normalizar("despesas-veiculo", { ...base, valor_total: "0" })).toThrow(/valor/);
    expect(() => normalizar("despesas-veiculo", { ...base, valor_total: "-5" })).toThrow(
      /inválido/,
    );
    expect(() => normalizar("despesas-veiculo", { ...base, tipo: "multa" })).toThrow(/Tipo/);
  });

  it("edição parcial aproveita o registro atual", () => {
    const atual = { maquina_id: "m1", tipo: "seguro", data: "2026-06-15", valor_total: 3099.95 };
    const out = normalizar("despesas-veiculo", { observacoes: "apólice renovada" }, atual);
    expect(out).toEqual({ observacoes: "apólice renovada" });
  });

  it("IPVA e licenciamento vão em Impostos e Taxas; seguro e outros em Outras Despesas", () => {
    expect(categoriaFinanceira("despesas-veiculo", { tipo: "ipva" })).toBe("Impostos e Taxas");
    expect(categoriaFinanceira("despesas-veiculo", { tipo: "licenciamento" })).toBe(
      "Impostos e Taxas",
    );
    expect(categoriaFinanceira("despesas-veiculo", { tipo: "seguro" })).toBe("Outras Despesas");
    expect(categoriaFinanceira("despesas-veiculo", { tipo: "outros" })).toBe("Outras Despesas");
    // recursos antigos continuam com a categoria de sempre
    expect(categoriaFinanceira("manutencoes", {})).toBe("Manutenção de Máquinas");
    expect(categoriaFinanceira("abastecimentos", {})).toBe("Combustíveis e Lubrificantes");
  });
});
