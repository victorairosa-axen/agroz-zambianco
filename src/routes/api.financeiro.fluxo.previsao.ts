import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body } from "@/lib/db.server";

interface PrevisaoCelula {
  ano: number;
  grupo: string;
  mes: number;
  valor: number;
}

export const Route = createFileRoute("/api/financeiro/fluxo/previsao")({
  server: {
    handlers: {
      PATCH: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const payload = await body<PrevisaoCelula>(request);
          const rows = ok(
            await sb
              .from("contas_pagar_previsao")
              .upsert(
                {
                  ano: payload.ano,
                  grupo: payload.grupo,
                  mes: payload.mes,
                  valor: String(payload.valor),
                },
                { onConflict: "ano,grupo,mes" },
              )
              .select(),
          );
          return json(rows[0]);
        }),
    },
  },
});
