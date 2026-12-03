import { createFileRoute } from "@tanstack/react-router";
import { getSupabaseServidor, json, handle, body } from "@/lib/db.server";
import { exigirToken, sincronizarLote, type LoteSincronizacao } from "@/lib/nfe.server";

export const Route = createFileRoute("/api/nfe/sincronizar")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          exigirToken(request);
          const lote = await body<LoteSincronizacao>(request);
          return json(await sincronizarLote(getSupabaseServidor(), lote));
        }),
    },
  },
});
