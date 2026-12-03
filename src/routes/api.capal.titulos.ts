import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, json, query } from "@/lib/db.server";
import { titulosCapal } from "@/lib/capal-telas.server";

// Títulos a pagar da CAPAL, com previsto × títulos do mês (login exigido pelo middleware de /api).
export const Route = createFileRoute("/api/capal/titulos")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => json(await titulosCapal(getSupabase(), query(request)))),
    },
  },
});
