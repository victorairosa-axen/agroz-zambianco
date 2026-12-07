import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, json, ok, query } from "@/lib/db.server";

const HOJE = () => new Date().toISOString().slice(0, 10);
const SOMA = (linhas: Record<string, unknown>[], campo: string) =>
  linhas.reduce((total, linha) => total + (Number(linha[campo]) || 0), 0);

export const Route = createFileRoute("/api/dashboard/resumo-real")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const p = query(request);
          const hoje = HOJE();
          const inicio = p.get("inicio") ?? `${hoje.slice(0, 7)}-01`;
          const fim = p.get("fim") ?? hoje;
          const horizonte = new Date(`${hoje}T00:00:00Z`);
          horizonte.setUTCDate(horizonte.getUTCDate() + 30);
          const ate30 = horizonte.toISOString().slice(0, 10);

          const [movimentos, pagar, receber, safras, glebas, aplicacoes] = await Promise.all([
            sb
              .from("extrato_lancamentos")
              .select("data, tipo, valor")
              .gte("data", inicio)
              .lte("data", fim)
              .limit(20000)
              .then(ok),
            sb
              .from("titulos_financeiros")
              .select("id, data_vencimento, valor_pendente, situacao")
              .eq("tipo", "pagar")
              .in("situacao", ["pendente", "parcial"])
              .gte("data_vencimento", hoje)
              .lte("data_vencimento", ate30)
              .limit(5000)
              .then(ok),
            sb
              .from("titulos_financeiros")
              .select("id, data_vencimento, valor_pendente, situacao")
              .eq("tipo", "receber")
              .in("situacao", ["pendente", "parcial"])
              .gte("data_vencimento", hoje)
              .lte("data_vencimento", ate30)
              .limit(5000)
              .then(ok),
            sb
              .from("producao_safras")
              .select("id, codigo, cultura_principal, status")
              .order("ano_inicio", { ascending: false })
              .limit(100)
              .then(ok),
            sb
              .from("producao_glebas")
              .select("id, producao_safra_id, codigo, imovel")
              .limit(5000)
              .then(ok),
            sb
              .from("producao_aplicacoes")
              .select("gleba_id, vencimento, status, total_ha")
              .limit(20000)
              .then(ok),
          ]);

          const entradas = movimentos.filter((m) => m.tipo === "entrada");
          const saidas = movimentos.filter((m) => m.tipo === "saida");
          const safraPorId = new Map(safras.map((s) => [String(s.id), s]));
          const glebaPorId = new Map(glebas.map((g) => [String(g.id), g]));
          const porSafra = new Map<
            string,
            {
              codigo: string;
              cultura: string | null;
              status: string;
              custo: number;
              glebas: number;
            }
          >();
          const porGleba = new Map<
            string,
            { safraId: string; safra: string; codigo: string; imovel: string; custo: number }
          >();
          const vencimentos = new Map<string, number>();
          for (const s of safras)
            porSafra.set(String(s.id), {
              codigo: String(s.codigo),
              cultura: (s.cultura_principal as string | null) ?? null,
              status: String(s.status),
              custo: 0,
              glebas: 0,
            });
          for (const g of glebas) {
            const safra = porSafra.get(String(g.producao_safra_id));
            if (safra) safra.glebas++;
            porGleba.set(String(g.id), {
              safraId: String(g.producao_safra_id),
              safra: safra?.codigo ?? "Safra sem identificação",
              codigo: String(g.codigo),
              imovel: String(g.imovel),
              custo: 0,
            });
          }
          for (const a of aplicacoes) {
            const valor = Number(a.total_ha) || 0;
            const gleba = porGleba.get(String(a.gleba_id));
            if (gleba) {
              gleba.custo += valor;
              const safra = porSafra.get(gleba.safraId);
              if (safra) safra.custo += valor;
            }
            const venc = a.vencimento ? String(a.vencimento).slice(0, 10) : "";
            if (venc >= hoje && a.status !== "pago")
              vencimentos.set(venc, (vencimentos.get(venc) ?? 0) + valor);
          }

          return json({
            periodo: { inicio, fim },
            movimentacao: {
              recebido: SOMA(entradas, "valor"),
              pago: SOMA(saidas, "valor"),
              quantidade_entradas: entradas.length,
              quantidade_saidas: saidas.length,
            },
            titulos_vencer_30_dias: {
              pagar: SOMA(pagar, "valor_pendente"),
              quantidade_pagar: pagar.length,
              receber: SOMA(receber, "valor_pendente"),
              quantidade_receber: receber.length,
            },
            custo_por_safra: [...porSafra.values()].map((s) => ({ ...s })),
            custo_por_gleba: [...porGleba.values()]
              .filter((g) => g.custo > 0)
              .sort((a, b) => b.custo - a.custo)
              .map(({ safraId: _safraId, ...g }) => g),
            vencimentos_aplicacoes: [...vencimentos.entries()]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([data, valor]) => ({ data, valor })),
          });
        }),
    },
  },
});
