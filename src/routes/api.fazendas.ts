import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body } from "@/lib/db.server";

export const Route = createFileRoute("/api/fazendas")({
  server: {
    handlers: {
      GET: () =>
        handle(async () => {
          const sb = getSupabase();
          return json(ok(await sb.from("fazendas").select("*").order("nome")));
        }),
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const data = await body<Record<string, unknown>>(request);
          const rows = ok(await sb.from("fazendas").insert(data).select());
          return json(rows[0], 201);
        }),
    },
  },
});
