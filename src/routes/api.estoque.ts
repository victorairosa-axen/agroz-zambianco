import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, query } from "@/lib/db.server";

export const Route = createFileRoute("/api/estoque")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const p = query(request);
          let q = sb
            .from("estoque_insumos")
            .select("*, insumo:insumos(nome, unidade_medida)")
            .order("created_at", { ascending: false });
          for (const campo of ["fazenda_id", "talhao_id", "safra_id", "cultivo_id", "insumo_id"]) {
            const v = p.get(campo);
            if (v) q = q.eq(campo, v);
          }
          const data = ok(await q);

          // Achatar o join para o formato esperado pelo frontend
          return json(
            data.map((item) => {
              const insumo =
                (item.insumo as { nome?: string; unidade_medida?: string } | null) ?? {};
              return {
                ...item,
                insumo: insumo.nome ?? "Insumo s/ nome",
                unidade: insumo.unidade_medida ?? "",
                qtd_estoque: Number(item.quantidade_estoque ?? 0),
                qtd_orcada: Number(item.quantidade_orcada ?? 0),
                qtd_consumida: Number(item.quantidade_consumida ?? 0),
                alerta_estouro:
                  Number(item.quantidade_consumida ?? 0) > Number(item.quantidade_orcada ?? 0),
              };
            }),
          );
        }),
    },
  },
});
