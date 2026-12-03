import { createFileRoute } from "@tanstack/react-router";
import { body, getSupabase, handle, json } from "@/lib/db.server";
import { exigirPapel } from "@/lib/auth.server";
import { criarConta, listarContas } from "@/lib/capal.server";
import type { EntradaConta } from "@/lib/capal/contas";

// Ajustes › Contas CAPAL. Nenhuma resposta traz a senha (nem cifrada).
export const Route = createFileRoute("/api/capal/contas")({
  server: {
    handlers: {
      GET: () => handle(async () => json(await listarContas(getSupabase()))),
      POST: ({ request }) =>
        handle(async () => {
          await exigirPapel(request, ["admin", "gestor"]);
          const entrada = await body<EntradaConta>(request);
          return json(await criarConta(getSupabase(), entrada), 201);
        }),
    },
  },
});
