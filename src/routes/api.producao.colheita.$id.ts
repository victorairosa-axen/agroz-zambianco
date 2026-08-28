import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";
import { glebaPorCodigo } from "@/lib/producao.server";

export const Route = createFileRoute("/api/producao/colheita/$id")({
  server: {
    handlers: {
      PATCH: ({ params, request }) =>
        handle(async () => {
          const sb = getSupabase();
          const corpo = await body<Record<string, unknown>>(request);
          // trocar a gleba do romaneio refaz o vínculo com o talhão
          if ("gleba_codigo" in corpo) {
            const atual = ok(
              await sb
                .from("producao_colheita")
                .select("producao_safra_id")
                .eq("id", params.id)
                .maybeSingle(),
            );
            if (!atual) throw new ApiError(404, "Romaneio não encontrado");
            const gleba = await glebaPorCodigo(sb, atual.producao_safra_id, corpo["gleba_codigo"]);
            corpo["gleba_id"] = gleba?.id ?? null;
          }
          const rows = ok(
            await sb.from("producao_colheita").update(corpo).eq("id", params.id).select(),
          );
          if (!rows.length) throw new ApiError(404, "Romaneio não encontrado");
          return json(rows[0]);
        }),
      DELETE: ({ params }) =>
        handle(async () => {
          const sb = getSupabase();
          ok(await sb.from("producao_colheita").delete().eq("id", params.id));
          return new Response(null, { status: 204 });
        }),
    },
  },
});
