import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, query } from "@/lib/db.server";

export const Route = createFileRoute("/api/funcionarios/folha")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const p = query(request);
          let q = sb.from("folha_pagamento").select("*").order("created_at", { ascending: false });
          if (p.get("fazenda_id")) q = q.eq("fazenda_id", p.get("fazenda_id")!);
          if (p.get("mes")) q = q.eq("mes", Number(p.get("mes")));
          if (p.get("ano")) q = q.eq("ano", Number(p.get("ano")));
          return json(ok(await q));
        }),
    },
  },
});
