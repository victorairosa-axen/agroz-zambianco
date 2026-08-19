import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok } from "@/lib/db.server";

export const Route = createFileRoute("/api/patrimonio/maquinas/$id/historico")({
  server: {
    handlers: {
      GET: ({ params }) =>
        handle(async () => {
          const sb = getSupabase();
          return json(
            ok(
              await sb
                .from("historico_km_maquinas")
                .select("*")
                .eq("maquina_id", params.id)
                .order("data_registro", { ascending: false }),
            ),
          );
        }),
    },
  },
});
