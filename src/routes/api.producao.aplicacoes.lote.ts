import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";
import { aplicacaoComDerivados, proximaOrdem } from "@/lib/producao.server";

export const Route = createFileRoute("/api/producao/aplicacoes/lote")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const brutas = await body<Record<string, unknown>[]>(request);
          if (!brutas.length) throw new ApiError(422, "Nenhuma linha para lançar");
          const ordens: Record<string, number> = {};
          const linhas = [];
          for (const bruta of brutas) {
            const corpo = await aplicacaoComDerivados(sb, bruta);
            if (!corpo) throw new ApiError(404, "Gleba não encontrada");
            const gleba = corpo["gleba_id"] as string;
            ordens[gleba] ??= await proximaOrdem(sb, "producao_aplicacoes", "gleba_id", gleba);
            corpo["ordem"] = ordens[gleba]++;
            linhas.push(corpo);
          }
          return json(ok(await sb.from("producao_aplicacoes").insert(linhas).select()), 201);
        }),
    },
  },
});
