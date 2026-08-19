import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, query } from "@/lib/db.server";

export const Route = createFileRoute("/api/dashboard/insumos-comprados")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const p = query(request);
          const fazendaId = p.get("fazenda_id");
          const safraId = p.get("safra_id");

          const movData = ok(
            await sb
              .from("movimentacoes_insumos")
              .select("*, estoque_insumos(insumo_id, fazenda_id, safra_id)")
              .eq("tipo", "entrada"),
          );
          const insumos = ok(await sb.from("insumos").select("id, nome, unidade_medida"));
          const insumoMap = new Map(insumos.map((i) => [i.id as string, i]));

          const agrupado = new Map<
            string,
            { insumo_nome: string; unidade: string; quantidade_total: number; valor_total: number }
          >();
          for (const m of movData) {
            const ei =
              (m.estoque_insumos as {
                insumo_id?: string;
                fazenda_id?: string;
                safra_id?: string;
              } | null) ?? {};
            if (fazendaId && ei.fazenda_id !== fazendaId) continue;
            if (safraId && ei.safra_id !== safraId) continue;
            const iid = ei.insumo_id ?? "";
            let item = agrupado.get(iid);
            if (!item) {
              const info = insumoMap.get(iid);
              item = {
                insumo_nome: (info?.nome as string) ?? "Desconhecido",
                unidade: (info?.unidade_medida as string) ?? "",
                quantidade_total: 0,
                valor_total: 0,
              };
              agrupado.set(iid, item);
            }
            item.quantidade_total += Number(m.quantidade ?? 0);
            item.valor_total += Number(m.valor_total ?? 0);
          }

          return json([...agrupado.values()].sort((a, b) => b.valor_total - a.valor_total));
        }),
    },
  },
});
