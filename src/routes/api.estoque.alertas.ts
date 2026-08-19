import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok } from "@/lib/db.server";

export const Route = createFileRoute("/api/estoque/alertas")({
  server: {
    handlers: {
      GET: () =>
        handle(async () => {
          const sb = getSupabase();
          const data = ok(await sb.from("estoque_insumos").select("*"));
          return json(
            data.filter((r) => Number(r.quantidade_consumida) > Number(r.quantidade_orcada)),
          );
        }),
    },
  },
});
