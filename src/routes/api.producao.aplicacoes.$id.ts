import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";
import { aplicacaoComDerivados } from "@/lib/producao.server";

export const Route = createFileRoute("/api/producao/aplicacoes/$id")({
  server: {
    handlers: {
      PATCH: ({ params, request }) =>
        handle(async () => {
          const sb = getSupabase();
          let corpo = await body<Record<string, unknown>>(request);
          // mudar preço ou dose rederiva preço/há, dose/alq e totais
          if ("preco" in corpo || "dose_ha" in corpo) {
            const atual = ok(
              await sb
                .from("producao_aplicacoes")
                .select("gleba_id,preco,dose_ha")
                .eq("id", params.id)
                .maybeSingle(),
            );
            if (!atual) throw new ApiError(404, "Aplicação não encontrada");
            const derivado = await aplicacaoComDerivados(sb, {
              gleba_id: atual.gleba_id,
              preco: corpo["preco"] ?? atual.preco,
              dose_ha: corpo["dose_ha"] ?? atual.dose_ha,
            });
            if (!derivado) throw new ApiError(404, "Gleba não encontrada");
            delete derivado["gleba_id"];
            corpo = { ...corpo, ...derivado };
          }
          const rows = ok(
            await sb.from("producao_aplicacoes").update(corpo).eq("id", params.id).select(),
          );
          if (!rows.length) throw new ApiError(404, "Aplicação não encontrada");
          return json(rows[0]);
        }),
      DELETE: ({ params }) =>
        handle(async () => {
          const sb = getSupabase();
          ok(await sb.from("producao_aplicacoes").delete().eq("id", params.id));
          return new Response(null, { status: 204 });
        }),
    },
  },
});
