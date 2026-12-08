import { LayoutDashboard, LayoutGrid } from "lucide-react";
import { describe, expect, it } from "vitest";
import { ITENS, NO_MAIS, PRINCIPAIS, itemDa, secaoDoCaminho, subAtiva } from "./menu";

describe("menu da barra de baixo", () => {
  it("principal + Mais cobrem todas as seções, sem repetir", () => {
    const todas = [...PRINCIPAIS, ...NO_MAIS];
    expect(new Set(todas).size).toBe(todas.length);
    expect([...todas].sort()).toEqual(ITENS.map((i) => i.href).sort());
  });

  it("cada subaba de uma seção tem ícone próprio", () => {
    for (const item of ITENS) {
      const icones = (item.subs ?? []).map((s) => s.icon);
      expect(new Set(icones).size, item.name).toBe(icones.length);
    }
  });

  it("nenhuma subaba usa ícone de grade (é o do botão de voltar)", () => {
    for (const item of ITENS)
      for (const s of item.subs ?? []) {
        expect(s.icon, `${item.name} · ${s.name}`).not.toBe(LayoutGrid);
        expect(s.icon, `${item.name} · ${s.name}`).not.toBe(LayoutDashboard);
      }
  });

  it("acha a seção pelo caminho, inclusive em telas filhas", () => {
    expect(secaoDoCaminho("/financeiro")?.href).toBe("/financeiro");
    expect(secaoDoCaminho("/patrimonio/maquinas/12")?.href).toBe("/patrimonio");
    expect(secaoDoCaminho("/login")).toBeUndefined();
  });

  it("subaba ativa vem do ?aba=, senão é a primeira", () => {
    const fin = itemDa("/financeiro");
    expect(subAtiva(fin, "pagar")?.aba).toBe("pagar");
    expect(subAtiva(fin, undefined)?.aba).toBe("geral");
    expect(subAtiva(fin, "inexistente")?.aba).toBe("geral");
    expect(subAtiva(itemDa("/dashboard"), "x")).toBeUndefined();
  });
});
