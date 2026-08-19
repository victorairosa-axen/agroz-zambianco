import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, query } from "@/lib/db.server";

export const Route = createFileRoute("/api/dashboard/indicadores")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const p = query(request);
          const filtros: [string, string | null][] = [
            ["fazenda_id", p.get("fazenda_id")],
            ["talhao_id", p.get("talhao_id")],
            ["safra_id", p.get("safra_id")],
            ["cultivo_id", p.get("cultivo_id")],
          ];

          let orcQuery = sb.from("orcamentos").select("valor_orcado, cultivo_id");
          for (const [campo, valor] of filtros) if (valor) orcQuery = orcQuery.eq(campo, valor);
          const ano = p.get("ano");
          if (ano) orcQuery = orcQuery.eq("ano", Number(ano));
          const orcData = ok(await orcQuery);

          let lancQuery = sb.from("lancamentos").select("valor, cultivo_id").eq("tipo", "pagar");
          for (const [campo, valor] of filtros) if (valor) lancQuery = lancQuery.eq(campo, valor);
          const lancData = ok(await lancQuery);

          const orcamentoTotal = orcData.reduce((a, o) => a + Number(o.valor_orcado), 0);
          const gastoTotal = lancData.reduce((a, l) => a + Number(l.valor), 0);

          const cultivos = ok(await sb.from("cultivos").select("id, nome"));
          const cultivoMap = new Map(cultivos.map((c) => [c.id as string, c.nome as string]));

          const caixa = new Map<string, { orcado: number; gasto: number }>();
          for (const o of orcData) {
            const cid = (o.cultivo_id as string) || "sem_cultivo";
            const item = caixa.get(cid) ?? { orcado: 0, gasto: 0 };
            item.orcado += Number(o.valor_orcado);
            caixa.set(cid, item);
          }
          for (const l of lancData) {
            const cid = (l.cultivo_id as string) || "sem_cultivo";
            const item = caixa.get(cid) ?? { orcado: 0, gasto: 0 };
            item.gasto += Number(l.valor);
            caixa.set(cid, item);
          }

          return json({
            orcamento_inicial: orcamentoTotal,
            valor_gasto: gastoTotal,
            orcamento_livre: orcamentoTotal - gastoTotal,
            caixa_por_cultivo: [...caixa.entries()].map(([cid, v]) => ({
              cultivo_id: cid,
              cultivo_nome: cultivoMap.get(cid) ?? "Sem cultivo",
              orcado: v.orcado,
              gasto: v.gasto,
              livre: v.orcado - v.gasto,
            })),
          });
        }),
    },
  },
});
