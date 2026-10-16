import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, body } from "@/lib/db.server";
import { validar, type EntradaValidacao } from "@/lib/importacao.server";

export const Route = createFileRoute("/api/importacao/validar")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          const r = await validar(getSupabase(), await body<EntradaValidacao>(request));
          return json({ destino: r.tipo.destino, resumo: r.resumo, linhas: r.linhas });
        }),
    },
  },
});
