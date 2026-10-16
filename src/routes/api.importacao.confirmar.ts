import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, body } from "@/lib/db.server";
import { confirmar, type EntradaConfirmacao } from "@/lib/importacao.server";

export const Route = createFileRoute("/api/importacao/confirmar")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const entrada = await body<EntradaConfirmacao>(request);
          // usuário responsável: só o que o token comprova, nunca o que o corpo diz
          entrada.usuario = null;
          const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
          if (token) {
            const { data } = await sb.auth.getUser(token);
            entrada.usuario = data.user?.email ?? null;
          }
          return json(await confirmar(sb, entrada), 201);
        }),
    },
  },
});
