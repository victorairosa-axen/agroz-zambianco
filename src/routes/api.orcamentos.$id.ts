import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";

export const Route = createFileRoute("/api/orcamentos/$id")({
  server: {
    handlers: {
      GET: ({ params }) =>
        handle(async () => {
          const sb = getSupabase();
          const data = ok(
            await sb.from("orcamentos").select("*").eq("id", params.id).maybeSingle(),
          );
          if (!data) throw new ApiError(404, "Orçamento não encontrado");
          return json(data);
        }),
      PATCH: ({ params, request }) =>
        handle(async () => {
          const sb = getSupabase();
          const data = await body<Record<string, unknown>>(request);
          if (!Object.keys(data).length) throw new ApiError(400, "Nenhum campo para atualizar");
          const rows = ok(await sb.from("orcamentos").update(data).eq("id", params.id).select());
          if (!rows.length) throw new ApiError(404, "Orçamento não encontrado");
          return json(rows[0]);
        }),
      DELETE: ({ params }) =>
        handle(async () => {
          const sb = getSupabase();
          ok(await sb.from("orcamentos").delete().eq("id", params.id));
          return new Response(null, { status: 204 });
        }),
    },
  },
});
