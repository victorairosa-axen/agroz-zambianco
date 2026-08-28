import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok } from "@/lib/db.server";

export const Route = createFileRoute("/api/producao/safras")({
  server: {
    handlers: {
      GET: () =>
        handle(async () => {
          const sb = getSupabase();
          return json(
            ok(
              await sb
                .from("vw_producao_safras")
                .select("*")
                .order("ano_inicio", { ascending: false })
                .order("codigo"),
            ),
          );
        }),
    },
  },
});
