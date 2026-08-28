import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";
import { recalcularCustosGleba } from "@/lib/producao.server";

export const Route = createFileRoute("/api/producao/glebas/$id")({
  server: {
    handlers: {
      PATCH: ({ params, request }) =>
        handle(async () => {
          const sb = getSupabase();
          const corpo = await body<Record<string, unknown>>(request);
          const rows = ok(
            await sb.from("producao_glebas").update(corpo).eq("id", params.id).select(),
          );
          if (!rows.length) throw new ApiError(404, "Gleba não encontrada");
          const gleba = rows[0] as Record<string, unknown>;

          // mudar a área muda o custo de cada insumo (preço/há × área)
          if ("area_ha" in corpo || "area_alq" in corpo) {
            await recalcularCustosGleba(sb, params.id, Number(gleba["area_ha"] ?? 0) || 0);
          }
          return json(gleba);
        }),
      DELETE: ({ params }) =>
        handle(async () => {
          const sb = getSupabase();
          ok(await sb.from("producao_glebas").delete().eq("id", params.id));
          return new Response(null, { status: 204 });
        }),
    },
  },
});
