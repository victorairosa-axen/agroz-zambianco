import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, query } from "@/lib/db.server";

export const Route = createFileRoute("/api/orcamentos")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const p = query(request);
          let q = sb.from("orcamentos").select("*").order("created_at", { ascending: false });
          for (const campo of ["fazenda_id", "talhao_id", "safra_id"]) {
            const v = p.get(campo);
            if (v) q = q.eq(campo, v);
          }
          const ano = p.get("ano");
          if (ano) q = q.eq("ano", Number(ano));
          const mes = p.get("mes");
          if (mes) q = q.eq("mes", Number(mes));
          return json(ok(await q));
        }),
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const data = await body<Record<string, unknown>>(request);
          const rows = ok(await sb.from("orcamentos").insert(data).select());
          return json(rows[0], 201);
        }),
    },
  },
});
