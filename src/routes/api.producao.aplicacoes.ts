import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";
import { aplicacaoComDerivados, proximaOrdem } from "@/lib/producao.server";

export const Route = createFileRoute("/api/producao/aplicacoes")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const corpo = await aplicacaoComDerivados(
            sb,
            await body<Record<string, unknown>>(request),
          );
          if (!corpo) throw new ApiError(404, "Gleba não encontrada");
          corpo["ordem"] = await proximaOrdem(
            sb,
            "producao_aplicacoes",
            "gleba_id",
            corpo["gleba_id"] as string,
          );
          const rows = ok(await sb.from("producao_aplicacoes").insert(corpo).select());
          return json(rows[0], 201);
        }),
    },
  },
});
