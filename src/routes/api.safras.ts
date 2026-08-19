import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body } from "@/lib/db.server";

export const Route = createFileRoute("/api/safras")({
  server: {
    handlers: {
      GET: () =>
        handle(async () => {
          const sb = getSupabase();
          return json(
            ok(await sb.from("safras").select("*").order("ano_inicio", { ascending: false })),
          );
        }),
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const data = await body<Record<string, unknown>>(request);
          const rows = ok(await sb.from("safras").insert(data).select());
          return json(rows[0], 201);
        }),
    },
  },
});
