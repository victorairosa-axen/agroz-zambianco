import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok } from "@/lib/db.server";

export const Route = createFileRoute("/api/financeiro/categorias-despesa")({
  server: {
    handlers: {
      GET: () =>
        handle(async () => {
          const sb = getSupabase();
          return json(ok(await sb.from("categorias_despesa").select("*").order("nome")));
        }),
    },
  },
});
