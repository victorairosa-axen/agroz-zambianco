import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";

interface CompraOrcamento {
  grupo: string;
  valor: number;
  justificativa?: string | null;
  ano?: number;
}

const fmtBrl = (v: number) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const Route = createFileRoute("/api/financeiro/fluxo/compras")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const payload = await body<CompraOrcamento>(request);
          const ano = payload.ano ?? 2026;

          const previsao = ok(
            await sb
              .from("contas_pagar_previsao")
              .select("valor")
              .eq("ano", ano)
              .eq("grupo", payload.grupo),
          );
          if (!previsao.length) throw new ApiError(404, `Grupo desconhecido: ${payload.grupo}`);
          const orcado = previsao.reduce((a, r) => a + Number(r.valor), 0);

          const compras = ok(
            await sb.from("compras_orcamento").select("valor").eq("grupo", payload.grupo),
          );
          const jaComprometido = compras.reduce((a, r) => a + Number(r.valor), 0);
          const disponivel = orcado - jaComprometido;
          const estouro = Number(payload.valor) > disponivel;

          if (estouro && !(payload.justificativa ?? "").trim()) {
            throw new ApiError(
              422,
              `Estouro de orçamento em ${payload.grupo}: disponível R$ ${fmtBrl(disponivel)} e compra de R$ ${fmtBrl(Number(payload.valor))}. Justificativa obrigatória.`,
            );
          }

          const rows = ok(
            await sb
              .from("compras_orcamento")
              .insert({
                grupo: payload.grupo,
                valor: String(payload.valor),
                justificativa: payload.justificativa ?? null,
                estouro,
              })
              .select(),
          );
          return json({ ...rows[0], disponivel_antes: disponivel }, 201);
        }),
    },
  },
});
