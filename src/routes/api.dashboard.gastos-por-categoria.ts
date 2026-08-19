import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, query } from "@/lib/db.server";

export const Route = createFileRoute("/api/dashboard/gastos-por-categoria")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const p = query(request);
          const fazendaId = p.get("fazenda_id");
          const safraId = p.get("safra_id");

          let lancQuery = sb.from("lancamentos").select("valor, categoria_id").eq("tipo", "pagar");
          if (fazendaId) lancQuery = lancQuery.eq("fazenda_id", fazendaId);
          if (safraId) lancQuery = lancQuery.eq("safra_id", safraId);
          const lancData = ok(await lancQuery);

          const categorias = ok(await sb.from("categorias_despesa").select("id, nome"));
          const catMap = new Map(categorias.map((c) => [String(c.id), c.nome as string]));

          const gastos = new Map<string, number>();
          for (const l of lancData) {
            const catId = l.categoria_id ? String(l.categoria_id) : "";
            if (catId) gastos.set(catId, (gastos.get(catId) ?? 0) + Number(l.valor));
          }

          return json(
            [...gastos.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([cid, valor]) => ({
                categoria: catMap.get(cid) ?? "Desconhecida",
                valor,
              })),
          );
        }),
    },
  },
});
