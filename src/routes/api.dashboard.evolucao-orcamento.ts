import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, query } from "@/lib/db.server";

export const Route = createFileRoute("/api/dashboard/evolucao-orcamento")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const p = query(request);
          const fazendaId = p.get("fazenda_id");
          const safraId = p.get("safra_id");
          const ano = p.get("ano");

          let orcQuery = sb.from("orcamentos").select("valor_orcado, mes");
          if (fazendaId) orcQuery = orcQuery.eq("fazenda_id", fazendaId);
          if (safraId) orcQuery = orcQuery.eq("safra_id", safraId);
          if (ano) orcQuery = orcQuery.eq("ano", Number(ano));
          const orcData = ok(await orcQuery);

          let lancQuery = sb
            .from("lancamentos")
            .select("valor, data_vencimento")
            .eq("tipo", "pagar");
          if (fazendaId) lancQuery = lancQuery.eq("fazenda_id", fazendaId);
          if (safraId) lancQuery = lancQuery.eq("safra_id", safraId);
          const lancData = ok(await lancQuery);

          const meses = Array.from({ length: 12 }, (_, i) => ({
            mes: i + 1,
            orcado: 0,
            gasto: 0,
          }));
          for (const o of orcData) {
            const m = Number(o.mes) || 1;
            meses[m - 1]!.orcado += Number(o.valor_orcado);
          }
          for (const l of lancData) {
            const dv = String(l.data_vencimento ?? "");
            if (dv) {
              const m = Number(dv.split("-")[1]);
              if (m >= 1 && m <= 12) meses[m - 1]!.gasto += Number(l.valor);
            }
          }
          return json(meses);
        }),
    },
  },
});
