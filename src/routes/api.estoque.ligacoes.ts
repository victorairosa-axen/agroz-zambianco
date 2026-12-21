import { createFileRoute } from "@tanstack/react-router";
import { body, getSupabase, handle, json } from "@/lib/db.server";
import { gravarLigacao } from "@/lib/estoque-compras.server";

export const Route = createFileRoute("/api/estoque/ligacoes")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => json(await gravarLigacao(getSupabase(), await body(request)))),
    },
  },
});
