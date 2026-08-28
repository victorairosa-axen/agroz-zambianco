import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";
import { proximaOrdem } from "@/lib/producao.server";

export const Route = createFileRoute("/api/producao/glebas/lote")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const linhas = await body<Record<string, unknown>[]>(request);
          if (!linhas.length) throw new ApiError(422, "Nenhuma linha para lançar");
          let ordem = await proximaOrdem(
            sb,
            "producao_glebas",
            "producao_safra_id",
            linhas[0]!["producao_safra_id"] as string,
          );
          for (const linha of linhas) linha["ordem"] = ordem++;
          return json(ok(await sb.from("producao_glebas").insert(linhas).select()), 201);
        }),
    },
  },
});
