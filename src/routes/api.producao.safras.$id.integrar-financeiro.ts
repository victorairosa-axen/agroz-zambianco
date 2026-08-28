import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, body } from "@/lib/db.server";
import { integrarFinanceiro } from "@/lib/producao.server";

export const Route = createFileRoute("/api/producao/safras/$id/integrar-financeiro")({
  server: {
    handlers: {
      POST: ({ params, request }) =>
        handle(async () =>
          integrarFinanceiro(
            getSupabase(),
            params.id,
            await body<Record<string, unknown>>(request),
          ),
        ),
    },
  },
});
