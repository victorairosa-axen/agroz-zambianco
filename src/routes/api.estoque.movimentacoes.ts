import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, query } from "@/lib/db.server";

export const Route = createFileRoute("/api/estoque/movimentacoes")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const p = query(request);
          let q = sb
            .from("movimentacoes_insumos")
            .select(
              "*, estoque_insumo:estoque_insumos(fazenda_id, talhao_id, insumo:insumos(nome, unidade_medida))",
            )
            .order("data_movimentacao", { ascending: false });
          if (p.get("tipo")) q = q.eq("tipo", p.get("tipo")!);
          const data = ok(await q);

          const fazendaId = p.get("fazenda_id");
          const talhaoId = p.get("talhao_id");
          const formatted = [];
          for (const mov of data) {
            const ei =
              (mov.estoque_insumo as {
                fazenda_id?: string;
                talhao_id?: string | null;
                insumo?: { nome?: string; unidade_medida?: string } | null;
              } | null) ?? {};
            if (fazendaId && ei.fazenda_id !== fazendaId) continue;
            if (talhaoId && ei.talhao_id !== talhaoId) continue;
            const { estoque_insumo: _ei, ...resto } = mov;
            formatted.push({
              ...resto,
              insumo: ei.insumo?.nome ?? "—",
              unidade: ei.insumo?.unidade_medida ?? "",
              fazenda_id: ei.fazenda_id ?? null,
              talhao_id: ei.talhao_id ?? null,
            });
          }
          return json(formatted);
        }),
    },
  },
});
