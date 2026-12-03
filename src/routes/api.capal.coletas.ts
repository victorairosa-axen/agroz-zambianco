import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, json, query } from "@/lib/db.server";
import { coletasCapal } from "@/lib/capal-telas.server";

// Últimas 30 coletas (login exigido pelo middleware de /api).
export const Route = createFileRoute("/api/capal/coletas")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => json(await coletasCapal(getSupabase(), query(request)))),
    },
  },
});
