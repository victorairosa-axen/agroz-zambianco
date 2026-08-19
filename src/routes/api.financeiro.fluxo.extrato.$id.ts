import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";

export const Route = createFileRoute("/api/financeiro/fluxo/extrato/$id")({
  server: {
    handlers: {
      PATCH: ({ params, request }) =>
        handle(async () => {
          const sb = getSupabase();
          const payload = await body<{ categoria: string | null }>(request);
          const rows = ok(
            await sb
              .from("extrato_lancamentos")
              .update({ categoria: payload.categoria })
              .eq("id", params.id)
              .select(),
          );
          if (!rows.length) throw new ApiError(404, "Lançamento não encontrado");
          return json(rows[0]);
        }),
    },
  },
});
