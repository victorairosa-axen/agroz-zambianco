import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, query } from "@/lib/db.server";
import { cronogramaSafra } from "@/lib/producao.server";
import { normalizarFiltroProdutor } from "@/lib/producao/produtores";

export const Route = createFileRoute("/api/producao/safras/$id/cronograma")({
  server: {
    handlers: {
      GET: ({ params, request }) =>
        handle(() => {
          const q = query(request);
          const ano = q.get("ano");
          return cronogramaSafra(
            getSupabase(),
            params.id,
            ano ? Number(ano) : null,
            normalizarFiltroProdutor(q.get("produtor")),
          );
        }),
    },
  },
});
