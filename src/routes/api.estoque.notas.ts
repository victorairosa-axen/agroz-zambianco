import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, json } from "@/lib/db.server";
import { criarNota, lerEnvio } from "@/lib/estoque-compras.server";

export const Route = createFileRoute("/api/estoque/notas")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => json(await criarNota(getSupabase(), await lerEnvio(request)), 201)),
    },
  },
});
