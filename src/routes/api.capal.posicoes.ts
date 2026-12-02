import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, json, query } from "@/lib/db.server";
import { posicoesCapal } from "@/lib/capal-telas.server";

// Saldos e limites, grãos, vendas futuras, romaneios e compras (login exigido pelo middleware de /api).
export const Route = createFileRoute("/api/capal/posicoes")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => json(await posicoesCapal(getSupabase(), query(request)))),
    },
  },
});
