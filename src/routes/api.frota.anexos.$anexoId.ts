import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, getSupabaseAdmin, handle, ok, ApiError } from "@/lib/db.server";

export const Route = createFileRoute("/api/frota/anexos/$anexoId")({
  server: {
    handlers: {
      DELETE: ({ params }) =>
        handle(async () => {
          const sb = getSupabase();
          const a = ok(
            await sb
              .from("manutencao_anexos")
              .select("caminho")
              .eq("id", params.anexoId)
              .maybeSingle(),
          ) as { caminho: string } | null;
          if (!a) throw new ApiError(404, "Anexo não encontrado");
          await getSupabaseAdmin().storage.from("manutencao-anexos").remove([a.caminho]);
          ok(await sb.from("manutencao_anexos").delete().eq("id", params.anexoId));
          return new Response(null, { status: 204 });
        }),
    },
  },
});
