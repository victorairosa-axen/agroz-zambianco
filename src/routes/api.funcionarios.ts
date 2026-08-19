import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, query } from "@/lib/db.server";

export const Route = createFileRoute("/api/funcionarios")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const fazendaId = query(request).get("fazenda_id");
          let q = sb.from("funcionarios").select("*").order("nome");
          if (fazendaId) q = q.eq("fazenda_id", fazendaId);
          return json(ok(await q));
        }),
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const data = await body<Record<string, unknown>>(request);
          const rows = ok(await sb.from("funcionarios").insert(data).select());
          return json(rows[0], 201);
        }),
    },
  },
});
