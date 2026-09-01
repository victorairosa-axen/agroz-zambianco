import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok } from "@/lib/db.server";

export const Route = createFileRoute("/api/nfe/status")({
  server: {
    handlers: {
      GET: () =>
        handle(async () => {
          const sb = getSupabase();
          const [captura, execucoes] = await Promise.all([
            sb.from("vw_nfe_status_captura").select("*").order("nome"),
            sb
              .from("nfe_sincronizacoes")
              .select("*")
              .order("iniciada_em", { ascending: false })
              .limit(20),
          ]);
          return json({ captura: ok(captura), execucoes: ok(execucoes) });
        }),
    },
  },
});
