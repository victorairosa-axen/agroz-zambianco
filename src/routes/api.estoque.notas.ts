import { createFileRoute } from "@tanstack/react-router";
import { body, getSupabase, handle, json } from "@/lib/db.server";
import { criarNota } from "@/lib/estoque-compras.server";

export const Route = createFileRoute("/api/estoque/notas")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => json(await criarNota(getSupabase(), await body(request)), 201)),
    },
  },
});
