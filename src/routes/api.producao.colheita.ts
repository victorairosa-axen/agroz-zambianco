import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body } from "@/lib/db.server";
import { vincularGleba } from "@/lib/producao.server";

export const Route = createFileRoute("/api/producao/colheita")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const bruta = await body<Record<string, unknown>>(request);
          const corpo = await vincularGleba(sb, bruta, bruta["producao_safra_id"] as string);
          const rows = ok(await sb.from("producao_colheita").insert(corpo).select());
          return json(rows[0], 201);
        }),
    },
  },
});
