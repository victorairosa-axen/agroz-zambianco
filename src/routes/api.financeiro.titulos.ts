import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, query } from "@/lib/db.server";

/** Títulos importados. visao=pendentes → só com saldo em aberto; visao=historico → todos (histórico comercial). */
export const Route = createFileRoute("/api/financeiro/titulos")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const p = query(request);
          let q = getSupabase()
            .from("titulos_financeiros")
            .select("*")
            .eq("tipo", p.get("tipo") === "receber" ? "receber" : "pagar")
            .order("data_vencimento", { ascending: true, nullsFirst: false })
            .limit(5000);
          if (p.get("visao") !== "historico") q = q.in("situacao", ["pendente", "parcial"]);
          return json(ok(await q));
        }),
    },
  },
});
