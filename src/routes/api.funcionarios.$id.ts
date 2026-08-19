import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";

export const Route = createFileRoute("/api/funcionarios/$id")({
  server: {
    handlers: {
      GET: ({ params }) =>
        handle(async () => {
          const sb = getSupabase();
          const data = ok(
            await sb.from("funcionarios").select("*").eq("id", params.id).maybeSingle(),
          );
          if (!data) throw new ApiError(404, "Funcionário não encontrado");
          return json(data);
        }),
      PATCH: ({ params, request }) =>
        handle(async () => {
          const sb = getSupabase();
          const data = await body<Record<string, unknown>>(request);
          if (!Object.keys(data).length) throw new ApiError(400, "Nenhum campo para atualizar");
          const rows = ok(await sb.from("funcionarios").update(data).eq("id", params.id).select());
          if (!rows.length) throw new ApiError(404, "Funcionário não encontrado");
          return json(rows[0]);
        }),
      DELETE: ({ params }) =>
        handle(async () => {
          const sb = getSupabase();
          ok(await sb.from("funcionarios").delete().eq("id", params.id));
          return new Response(null, { status: 204 });
        }),
    },
  },
});
