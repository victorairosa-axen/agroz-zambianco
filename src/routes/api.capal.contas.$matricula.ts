import { createFileRoute } from "@tanstack/react-router";
import { body, getSupabase, handle, json } from "@/lib/db.server";
import { alterarConta, removerConta } from "@/lib/capal.server";
import type { EntradaConta } from "@/lib/capal/contas";

// Alterar (titular, usuário, nova senha cifrada, ligar/pausar) ou remover o acesso.
export const Route = createFileRoute("/api/capal/contas/$matricula")({
  server: {
    handlers: {
      PATCH: ({ params, request }) =>
        handle(async () => {
          const entrada = await body<EntradaConta>(request);
          return json(await alterarConta(getSupabase(), params.matricula, entrada));
        }),
      DELETE: ({ params }) =>
        handle(async () => {
          return json(await removerConta(getSupabase(), params.matricula));
        }),
    },
  },
});
