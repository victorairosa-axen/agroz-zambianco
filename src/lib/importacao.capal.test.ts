import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { ApiError } from "./db.server";
import { MSG_EXTRATO_CAPAL_SO_PELO_COLETOR } from "./capal/fluxo";
import { validar, type EntradaValidacao } from "./importacao.server";

// R38: a rota recusa extrato com destino capal-* antes de consultar o banco.
// O cliente falso falha em qualquer uso: se a trava não vier primeiro, o teste quebra.
const bancoIntocavel = new Proxy(
  {},
  {
    get() {
      throw new Error("o banco não deveria ser consultado");
    },
  },
) as unknown as SupabaseClient;

const entrada = (conta_id: string | null): EntradaValidacao =>
  ({
    modulo: "financeiro",
    tipo: "extrato",
    contexto: { conta_id },
    linhas: [{ linha: 2, dados: { data: "2026-03-02", valor: "-10,00", historico: "TESTE" } }],
  }) as unknown as EntradaValidacao;

describe("importação de extrato na conta CAPAL (R38)", () => {
  it("recusa com 422 e mensagem clara, sem tocar no banco", async () => {
    const erro = await validar(bancoIntocavel, entrada("capal-1234")).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(422);
    expect((erro as ApiError).message).toBe(MSG_EXTRATO_CAPAL_SO_PELO_COLETOR);
  });

  it("conta de banco passa pela trava (segue para a validação normal, que usa o banco)", async () => {
    const erro = await validar(bancoIntocavel, entrada("bb")).catch((e: unknown) => e);
    expect(String((erro as Error).message)).toContain("o banco não deveria ser consultado");
  });
});
