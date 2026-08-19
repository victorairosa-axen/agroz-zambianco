import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, query } from "@/lib/db.server";

export const Route = createFileRoute("/api/financeiro/contas-receber")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const p = query(request);
          let q = sb.from("lancamentos").select("*").eq("tipo", "receber").order("data_vencimento");
          if (p.get("fazenda_id")) q = q.eq("fazenda_id", p.get("fazenda_id")!);
          if (p.get("status")) q = q.eq("status", p.get("status")!);
          if (p.get("data_inicio")) q = q.gte("data_vencimento", p.get("data_inicio")!);
          if (p.get("data_fim")) q = q.lte("data_vencimento", p.get("data_fim")!);
          return json(ok(await q));
        }),
    },
  },
});
