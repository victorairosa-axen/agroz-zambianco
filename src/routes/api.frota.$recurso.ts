import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, query, ApiError } from "@/lib/db.server";
import {
  TABELAS,
  isRecurso,
  normalizar,
  completarFazenda,
  sincronizarFinanceiro,
  lancarEstoque,
  atualizarLeituras,
} from "@/lib/frota.server";

const SELECT: Record<string, string> = {
  abastecimentos: "*, maquina:maquinas(nome, tipo)",
  manutencoes: "*, maquina:maquinas(nome, tipo)",
  compras_combustivel: "*",
  compras_insumos: "*, maquina:maquinas(nome, tipo), insumo:insumos(nome, unidade_medida)",
  despesas_veiculos: "*, maquina:maquinas(nome, tipo)",
};

export const Route = createFileRoute("/api/frota/$recurso")({
  server: {
    handlers: {
      GET: ({ params, request }) =>
        handle(async () => {
          if (!isRecurso(params.recurso)) throw new ApiError(404, "Recurso inválido");
          const tabela = TABELAS[params.recurso];
          const sb = getSupabase();
          const p = query(request);
          let q = sb.from(tabela).select(SELECT[tabela]!).order("data", { ascending: false });
          for (const c of ["fazenda_id", "maquina_id"]) {
            const v = p.get(c);
            if (v && !(c === "maquina_id" && tabela === "compras_combustivel")) q = q.eq(c, v);
          }
          if (p.get("data_inicio")) q = q.gte("data", p.get("data_inicio")!);
          if (p.get("data_fim")) q = q.lte("data", p.get("data_fim")!);
          return json(ok(await q.limit(1000)));
        }),
      POST: ({ params, request }) =>
        handle(async () => {
          if (!isRecurso(params.recurso)) throw new ApiError(404, "Recurso inválido");
          const recurso = params.recurso;
          const sb = getSupabase();
          const raw = await body<Record<string, unknown>>(request);
          const dados = normalizar(recurso, raw);
          await completarFazenda(sb, dados);
          const rows = ok(await sb.from(TABELAS[recurso]).insert(dados).select());
          const reg = rows[0] as Record<string, unknown>;
          if (raw["gerar_financeiro"] !== false) await sincronizarFinanceiro(sb, recurso, reg);
          if (recurso === "compras-insumos" && raw["gerar_estoque"] !== false) await lancarEstoque(sb, reg);
          await atualizarLeituras(sb, recurso, reg);
          const final = ok(await sb.from(TABELAS[recurso]).select("*").eq("id", reg["id"] as string).single());
          return json(final, 201);
        }),
    },
  },
});
