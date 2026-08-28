import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";
import { vincularGleba } from "@/lib/producao.server";

export const Route = createFileRoute("/api/producao/colheita/lote")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const brutas = await body<Record<string, unknown>[]>(request);
          if (!brutas.length) throw new ApiError(422, "Nenhuma linha para lançar");
          const linhas = [];
          for (const bruta of brutas) {
            linhas.push(await vincularGleba(sb, bruta, bruta["producao_safra_id"] as string));
          }
          return json(ok(await sb.from("producao_colheita").insert(linhas).select()), 201);
        }),
    },
  },
});
