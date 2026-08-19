import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, ApiError } from "@/lib/db.server";

export const Route = createFileRoute("/api/financeiro/notas-fiscais/$id")({
  server: {
    handlers: {
      GET: ({ params }) =>
        handle(async () => {
          const sb = getSupabase();
          const rows = ok(await sb.from("notas_fiscais").select("*").eq("id", params.id));
          if (!rows.length) throw new ApiError(404, "Nota fiscal não encontrada");
          return json(rows[0]);
        }),
    },
  },
});
