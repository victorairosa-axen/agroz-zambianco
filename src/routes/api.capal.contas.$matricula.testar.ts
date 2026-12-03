import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, json } from "@/lib/db.server";
import { exigirPapel } from "@/lib/auth.server";
import { pedirTeste } from "@/lib/capal.server";

// "Testar acesso": o coletor atende no próximo `testar-pendentes`.
export const Route = createFileRoute("/api/capal/contas/$matricula/testar")({
  server: {
    handlers: {
      POST: ({ params, request }) =>
        handle(async () => {
          await exigirPapel(request, ["admin", "gestor"]);
          return json(await pedirTeste(getSupabase(), params.matricula));
        }),
    },
  },
});
