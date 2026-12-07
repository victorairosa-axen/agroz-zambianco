import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, getSupabaseAdmin, json, handle, ok, body, ApiError } from "@/lib/db.server";
import {
  TABELAS,
  isRecurso,
  normalizar,
  completarFazenda,
  sincronizarFinanceiro,
  removerFinanceiro,
  estornarEstoque,
  lancarEstoque,
  atualizarLeituras,
} from "@/lib/frota.server";

export const Route = createFileRoute("/api/frota/$recurso/$id")({
  server: {
    handlers: {
      PATCH: ({ params, request }) =>
        handle(async () => {
          if (!isRecurso(params.recurso)) throw new ApiError(404, "Recurso inválido");
          const recurso = params.recurso;
          const tabela = TABELAS[recurso];
          const sb = getSupabase();
          const atual = ok(await sb.from(tabela).select("*").eq("id", params.id).maybeSingle());
          if (!atual) throw new ApiError(404, "Registro não encontrado");
          const raw = await body<Record<string, unknown>>(request);
          const dados = normalizar(recurso, raw, atual);
          await completarFazenda(sb, dados);
          if (recurso === "compras-insumos") await estornarEstoque(sb, atual);
          ok(await sb.from(tabela).update(dados).eq("id", params.id));
          const reg = ok(await sb.from(tabela).select("*").eq("id", params.id).single()) as Record<
            string,
            unknown
          >;
          await sincronizarFinanceiro(sb, recurso, reg);
          if (recurso === "compras-insumos" && (atual["estoque_insumo_id"] || raw["gerar_estoque"]))
            await lancarEstoque(sb, reg);
          await atualizarLeituras(sb, recurso, reg);
          return json(ok(await sb.from(tabela).select("*").eq("id", params.id).single()));
        }),
      DELETE: ({ params }) =>
        handle(async () => {
          if (!isRecurso(params.recurso)) throw new ApiError(404, "Recurso inválido");
          const tabela = TABELAS[params.recurso];
          const sb = getSupabase();
          const atual = ok(await sb.from(tabela).select("*").eq("id", params.id).maybeSingle());
          if (!atual) throw new ApiError(404, "Registro não encontrado");
          if (params.recurso === "compras-insumos") await estornarEstoque(sb, atual);
          if (params.recurso === "manutencoes") {
            const anexos = ok(
              await sb.from("manutencao_anexos").select("caminho").eq("manutencao_id", params.id),
            );
            if (anexos.length)
              await getSupabaseAdmin()
                .storage.from("manutencao-anexos")
                .remove(anexos.map((a) => a.caminho as string));
          }
          ok(await sb.from(tabela).delete().eq("id", params.id));
          await removerFinanceiro(sb, atual);
          return new Response(null, { status: 204 });
        }),
    },
  },
});
