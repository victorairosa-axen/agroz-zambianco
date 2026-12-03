import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, json, query } from "@/lib/db.server";
import { romaneiosCapal } from "@/lib/capal-telas.server";

// Romaneios da CAPAL cruzados com a Coleta da safra (login exigido pelo middleware de /api).
export const Route = createFileRoute("/api/capal/romaneios")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => json(await romaneiosCapal(getSupabase(), query(request)))),
    },
  },
});
