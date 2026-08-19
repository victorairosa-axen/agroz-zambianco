import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";

interface ExtratoCreate {
  data: string;
  fornecedor: string;
  valor: number;
  tipo: string;
  historico?: string | null;
  categoria?: string | null;
  observacao?: string | null;
  conta_id?: string | null;
  origem?: string;
}

export const Route = createFileRoute("/api/financeiro/fluxo/extrato")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          const payload = await body<ExtratoCreate>(request);
          if (payload.tipo !== "entrada" && payload.tipo !== "saida") {
            throw new ApiError(422, "tipo deve ser 'entrada' ou 'saida'");
          }
          const sb = getSupabase();
          const rows = ok(
            await sb
              .from("extrato_lancamentos")
              .insert({
                data: payload.data,
                fornecedor: (payload.fornecedor || "").toUpperCase(),
                valor: String(Math.abs(Number(payload.valor))),
                tipo: payload.tipo,
                historico: payload.historico ?? "Lançamento manual",
                categoria: payload.categoria ?? null,
                observacao: payload.observacao ?? null,
                conta_id: payload.conta_id ?? null,
                origem: payload.origem ?? "manual",
              })
              .select(),
          );
          return json(rows[0], 201);
        }),
    },
  },
});
