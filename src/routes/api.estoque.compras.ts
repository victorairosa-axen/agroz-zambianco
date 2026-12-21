import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, json, query } from "@/lib/db.server";
import { painelCompras } from "@/lib/estoque-compras.server";

/** Estoque agrícola, compras da loja, notas manuais e ligações (`?produtor=&safra=`). */
export const Route = createFileRoute("/api/estoque/compras")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => json(await painelCompras(getSupabase(), query(request)))),
    },
  },
});
