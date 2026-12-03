import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it } from "vitest";
import { clienteDeLimpeza } from "./db.server";
import { estornarEstoque, sincronizarFinanceiro } from "./frota.server";
import { integrarFinanceiro } from "./producao.server";

// R12: com o RLS do D8, o gestor não apaga, e o banco responde "0 linhas" sem
// erro. Este cliente falso faz o mesmo: o do usuário (podeApagar = false)
// apaga nada em silêncio; o de serviço apaga. Os dois veem as mesmas tabelas.
type Linha = Record<string, unknown>;
type Banco = Record<string, Linha[]>;

function clienteFalso(banco: Banco, podeApagar: boolean): SupabaseClient {
  let seq = 1000;
  const from = (tabela: string) => {
    const filtros: Array<(l: Linha) => boolean> = [];
    let op: "select" | "insert" | "update" | "delete" = "select";
    let valores: Linha | Linha[] = {};
    let limite = Infinity;
    let um: "single" | "maybe" | null = null;
    const linhas = () => (banco[tabela] ??= []);
    const casa = (l: Linha) => filtros.every((f) => f(l));
    const executar = () => {
      if (op === "insert") {
        const novas = (Array.isArray(valores) ? valores : [valores]).map((v) => ({
          id: String(seq++),
          ...v,
        }));
        linhas().push(...novas);
        return { data: novas, error: null };
      }
      if (op === "update") {
        const alvo = linhas().filter(casa);
        for (const l of alvo) Object.assign(l, valores);
        return { data: alvo, error: null };
      }
      if (op === "delete") {
        if (!podeApagar) return { data: [], error: null };
        const alvo = linhas().filter(casa);
        banco[tabela] = linhas().filter((l) => !casa(l));
        return { data: alvo, error: null };
      }
      const achadas = linhas().filter(casa).slice(0, limite);
      if (um) return { data: achadas[0] ?? null, error: null };
      return { data: achadas, error: null };
    };
    const q = {
      select: () => q,
      insert: (v: Linha | Linha[]) => ((op = "insert"), (valores = v), q),
      update: (v: Linha) => ((op = "update"), (valores = v), q),
      delete: () => ((op = "delete"), q),
      eq: (c: string, v: unknown) => (filtros.push((l) => l[c] === v), q),
      is: (c: string, v: unknown) => (filtros.push((l) => (l[c] ?? null) === v), q),
      limit: (n: number) => ((limite = n), q),
      maybeSingle: () => ((um = "maybe"), q),
      single: () => ((um = "single"), q),
      then: (res: (r: unknown) => unknown, rej?: (e: unknown) => unknown) =>
        Promise.resolve().then(executar).then(res, rej),
    };
    return q;
  };
  return { from } as unknown as SupabaseClient;
}

const previsoes = (b: Banco) =>
  (b["contas_pagar_previsao"] ?? []).filter((l) => l["grupo"] === "SAFRA");

function bancoDaSafra(): Banco {
  return {
    producao_safras: [{ id: "s1", codigo: "S1" }],
    vw_producao_cronograma: [{ producao_safra_id: "s1", ano: 2026, mes: 3, valor: 100 }],
    contas_pagar_previsao: [],
  };
}

describe("R12: limpeza interna de uma gravação do gestor", () => {
  it("integrar a mesma safra duas vezes deixa uma previsão só", async () => {
    const b = bancoDaSafra();
    const gestor = clienteFalso(b, false);
    const servico = clienteFalso(b, true);
    for (let i = 0; i < 2; i++) {
      const r = await integrarFinanceiro(gestor, "s1", { ano: 2026, grupo: "SAFRA" }, servico);
      expect(r.status).toBe(200);
    }
    expect(previsoes(b)).toHaveLength(12);
    expect(previsoes(b).reduce((s, l) => s + Number(l["valor"]), 0)).toBe(100);
  });

  it("sem a service role, a segunda integração recusa em vez de duplicar", async () => {
    const b = bancoDaSafra();
    const gestor = clienteFalso(b, false);
    await integrarFinanceiro(gestor, "s1", { ano: 2026, grupo: "SAFRA" }, gestor);
    await expect(
      integrarFinanceiro(gestor, "s1", { ano: 2026, grupo: "SAFRA" }, gestor),
    ).rejects.toMatchObject({
      status: 500,
    });
    expect(previsoes(b)).toHaveLength(12);
  });

  it("registro da frota que deixa de gerar despesa: o lançamento some", async () => {
    const b: Banco = {
      manutencoes: [{ id: "m1", lancamento_financeiro_id: "l1", valor_total: 0 }],
      lancamentos_financeiros: [{ id: "l1", valor: 50 }],
    };
    const reg = { ...b["manutencoes"]![0]! };
    await sincronizarFinanceiro(clienteFalso(b, false), "manutencoes", reg, clienteFalso(b, true));
    expect(b["lancamentos_financeiros"]).toHaveLength(0);
    expect(b["manutencoes"]![0]!["lancamento_financeiro_id"]).toBeNull();
  });

  it("frota sem a service role: recusa e devolve o vínculo", async () => {
    const b: Banco = {
      manutencoes: [{ id: "m1", lancamento_financeiro_id: "l1", valor_total: 0 }],
      lancamentos_financeiros: [{ id: "l1", valor: 50 }],
    };
    const gestor = clienteFalso(b, false);
    await expect(
      sincronizarFinanceiro(gestor, "manutencoes", { ...b["manutencoes"]![0]! }, gestor),
    ).rejects.toMatchObject({ status: 500 });
    expect(b["lancamentos_financeiros"]).toHaveLength(1);
    expect(b["manutencoes"]![0]!["lancamento_financeiro_id"]).toBe("l1");
  });

  it("editar compra de insumo com estoque: a movimentação antiga some e a quantidade volta", async () => {
    const b: Banco = {
      compras_insumos: [
        { id: "c1", estoque_insumo_id: "e1", movimentacao_id: "mv1", quantidade: 10 },
      ],
      estoque_insumos: [{ id: "e1", quantidade_estoque: 30 }],
      movimentacoes_insumos: [{ id: "mv1", quantidade: 10 }],
    };
    await estornarEstoque(
      clienteFalso(b, false),
      { ...b["compras_insumos"]![0]! },
      clienteFalso(b, true),
    );
    expect(b["movimentacoes_insumos"]).toHaveLength(0);
    expect(b["estoque_insumos"]![0]!["quantidade_estoque"]).toBe(20);
  });

  it("estoque sem a service role: recusa sem mexer na quantidade nem no vínculo", async () => {
    const b: Banco = {
      compras_insumos: [
        { id: "c1", estoque_insumo_id: "e1", movimentacao_id: "mv1", quantidade: 10 },
      ],
      estoque_insumos: [{ id: "e1", quantidade_estoque: 30 }],
      movimentacoes_insumos: [{ id: "mv1", quantidade: 10 }],
    };
    const gestor = clienteFalso(b, false);
    await expect(
      estornarEstoque(gestor, { ...b["compras_insumos"]![0]! }, gestor),
    ).rejects.toMatchObject({
      status: 500,
    });
    expect(b["movimentacoes_insumos"]).toHaveLength(1);
    expect(b["estoque_insumos"]![0]!["quantidade_estoque"]).toBe(30);
    expect(b["compras_insumos"]![0]).toMatchObject({
      estoque_insumo_id: "e1",
      movimentacao_id: "mv1",
    });
  });
});

describe("R12: qual cliente faz a limpeza", () => {
  const antes = { ...process.env };
  afterEach(() => {
    process.env = { ...antes };
  });

  it("com a service role no servidor, é o cliente de serviço, não o do usuário", () => {
    delete process.env["SUPABASE_SERVICE_ROLE_KEY"];
    process.env["SERVICE_ROLE_KEY"] = "chave-de-teste";
    const doUsuario = clienteFalso({}, false);
    expect(clienteDeLimpeza(doUsuario)).not.toBe(doUsuario);
  });

  it("sem a service role, fica o cliente da rota (e apagarConferido recusa se não apagar)", () => {
    delete process.env["SUPABASE_SERVICE_ROLE_KEY"];
    delete process.env["SERVICE_ROLE_KEY"];
    const doUsuario = clienteFalso({}, false);
    expect(clienteDeLimpeza(doUsuario)).toBe(doUsuario);
  });
});
