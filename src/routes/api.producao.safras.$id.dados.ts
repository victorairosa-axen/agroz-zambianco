import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, query } from "@/lib/db.server";
import { dadosSafra } from "@/lib/producao.server";
import { normalizarFiltroProdutor } from "@/lib/producao/produtores";

export const Route = createFileRoute("/api/producao/safras/$id/dados")({
  server: {
    handlers: {
      // ?produtor=<id>|sem recorta a safra para um produtor (padrão: todos)
      GET: ({ params, request }) =>
        handle(() =>
          dadosSafra(
            getSupabase(),
            params.id,
            normalizarFiltroProdutor(query(request).get("produtor")),
          ),
        ),
    },
  },
});
