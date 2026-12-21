import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle } from "@/lib/db.server";
import { apagarLigacao } from "@/lib/estoque-compras.server";

export const Route = createFileRoute("/api/estoque/ligacoes/$id")({
  server: {
    handlers: {
      DELETE: ({ params }) =>
        handle(async () => {
          await apagarLigacao(getSupabase(), params.id);
          return new Response(null, { status: 204 });
        }),
    },
  },
});
