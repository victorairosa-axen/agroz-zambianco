import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok } from "@/lib/db.server";

export const Route = createFileRoute("/api/nfe/certificados")({
  server: {
    handlers: {
      GET: () =>
        handle(async () => {
          const sb = getSupabase();
          const certs = ok(
            await sb.from("nfe_certificados").select("*, nfe_controle_nsu(ult_nsu, atualizado_em)"),
          ) as Array<
            Record<string, unknown> & {
              nfe_controle_nsu: { ult_nsu: string; atualizado_em: string }[] | null;
            }
          >;
          return json(
            certs.map(({ nfe_controle_nsu, ...c }) => ({
              ...c,
              ult_nsu: nfe_controle_nsu?.[0]?.ult_nsu ?? null,
              nsu_atualizado_em: nfe_controle_nsu?.[0]?.atualizado_em ?? null,
            })),
          );
        }),
    },
  },
});
