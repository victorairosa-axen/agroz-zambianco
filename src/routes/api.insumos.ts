import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, query } from "@/lib/db.server";

export const Route = createFileRoute("/api/insumos")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const categoriaId = query(request).get("categoria_id");
          let q = sb.from("insumos").select("*").order("nome");
          if (categoriaId) q = q.eq("categoria_id", categoriaId);
          return json(ok(await q));
        }),
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const data = await body<Record<string, unknown>>(request);
          const rows = ok(await sb.from("insumos").insert(data).select());
          return json(rows[0], 201);
        }),
    },
  },
});
