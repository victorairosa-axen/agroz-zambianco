import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, query } from "@/lib/db.server";
import { MESES } from "@/lib/fluxo.server";
import { contaEntraNoFluxo, filtroDoFluxoGeral } from "@/lib/capal/fluxo";

export const Route = createFileRoute("/api/financeiro/fluxo/dados")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const ano = Number(query(request).get("ano") ?? 2026);
          // conta CAPAL nos totais do fluxo (decisão D4, src/lib/capal/fluxo.ts)
          const soFluxoGeral = filtroDoFluxoGeral();
          let consultaExtrato = sb
            .from("extrato_lancamentos")
            .select("*")
            .gte("data", `${ano}-01-01`)
            .lte("data", `${ano}-12-31`);
          if (soFluxoGeral) consultaExtrato = consultaExtrato.or(soFluxoGeral);

          const [
            extrato,
            previsaoRows,
            capalRows,
            financiamentos,
            regras,
            categorias,
            contas,
            importacoes,
            compras,
          ] = await Promise.all([
            consultaExtrato.order("data").order("created_at").limit(20000).then(ok),
            sb.from("contas_pagar_previsao").select("*").eq("ano", ano).order("grupo").then(ok),
            sb.from("capal_matriculas").select("*").eq("ano", ano).then(ok),
            sb.from("financiamentos").select("*").order("mes_primeira_parcela").then(ok),
            sb.from("regras_classificacao").select("*").order("prioridade").then(ok),
            sb.from("categorias_extrato").select("nome").order("nome").then(ok),
            sb.from("contas_bancarias").select("*").order("nome").then(ok),
            sb
              .from("importacoes")
              .select("*")
              .order("created_at", { ascending: false })
              .limit(30)
              .then(ok),
            sb
              .from("compras_orcamento")
              .select("*")
              .order("created_at", { ascending: false })
              .limit(50)
              .then(ok),
          ]);

          // matrizes grupo × 12 meses (ordem estável de grupos)
          const grupos = new Map<string, { grupo: string; natureza: unknown; meses: number[] }>();
          for (const r of previsaoRows) {
            let g = grupos.get(r.grupo as string);
            if (!g) {
              g = { grupo: r.grupo as string, natureza: r.natureza, meses: Array(12).fill(0) };
              grupos.set(r.grupo as string, g);
            }
            g.meses[(r.mes as number) - 1] = Number(r.valor);
          }

          const matriculas = new Map<string, { matricula: string; meses: number[] }>();
          for (const r of capalRows) {
            const nome = (r.matricula as string | null) ?? "CONSOLIDADO";
            let m = matriculas.get(nome);
            if (!m) {
              m = { matricula: nome, meses: Array(12).fill(0) };
              matriculas.set(nome, m);
            }
            m.meses[(r.mes as number) - 1] = (m.meses[(r.mes as number) - 1] ?? 0) + Number(r.valor);
          }

          // acertos por regra (linhas do extrato que casam com o padrão)
          for (const regra of regras as Record<string, unknown>[]) {
            const padrao = String(regra["contem"]).toUpperCase();
            regra["acertos"] = extrato.filter((r) =>
              `${r.fornecedor ?? ""} ${r.historico ?? ""}`.toUpperCase().includes(padrao),
            ).length;
          }

          return json({
            ano,
            meses: MESES,
            categorias: categorias.map((c) => c.nome),
            contas_bancarias: contas.filter((c) => contaEntraNoFluxo(c.id as string)),
            extrato,
            previsao: [...grupos.values()],
            capal: [...matriculas.values()],
            financiamentos,
            regras,
            importacoes,
            compras,
          });
        }),
    },
  },
});
