import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";

export const Route = createFileRoute("/api/financeiro/lancamentos/$id/baixar")({
  server: {
    handlers: {
      PATCH: ({ params, request }) =>
        handle(async () => {
          const sb = getSupabase();
          const data = await body<{ data_baixa: string }>(request);
          const rows = ok(
            await sb
              .from("lancamentos")
              .update({ status: "baixado", data_baixa: data.data_baixa })
              .eq("id", params.id)
              .select(),
          );
          if (!rows.length) throw new ApiError(404, "Lançamento não encontrado");
          return json(rows[0]);
        }),
    },
  },
});
