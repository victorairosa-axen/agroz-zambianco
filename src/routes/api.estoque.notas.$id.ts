import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, json } from "@/lib/db.server";
import { apagarNota, editarNota, lerEnvio } from "@/lib/estoque-compras.server";

/** Só notas lançadas à mão: as da CAPAL ficam em outra tabela e não se alteram aqui. */
export const Route = createFileRoute("/api/estoque/notas/$id")({
  server: {
    handlers: {
      PATCH: ({ params, request }) =>
        handle(async () =>
          json(await editarNota(getSupabase(), params.id, await lerEnvio(request))),
        ),
      DELETE: ({ params }) =>
        handle(async () => {
          await apagarNota(getSupabase(), params.id);
          return new Response(null, { status: 204 });
        }),
    },
  },
});
