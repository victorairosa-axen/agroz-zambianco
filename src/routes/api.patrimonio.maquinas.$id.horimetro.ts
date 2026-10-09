import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";
import { registrarHorimetro } from "@/lib/frota.server";

export const Route = createFileRoute("/api/patrimonio/maquinas/$id/horimetro")({
  server: {
    handlers: {
      GET: ({ params }) =>
        handle(async () => {
          const sb = getSupabase();
          return json(
            ok(
              await sb
                .from("historico_horimetro_maquinas")
                .select("*")
                .eq("maquina_id", params.id)
                .order("data_registro", { ascending: true })
                .order("horimetro", { ascending: true }),
            ),
          );
        }),
      POST: ({ params, request }) =>
        handle(async () => {
          const sb = getSupabase();
          const p = await body<{ horimetro: number; data_registro?: string; obs?: string }>(request);
          const h = Number(p.horimetro);
          if (!Number.isFinite(h) || h < 0) throw new ApiError(422, "Horímetro inválido");
          await registrarHorimetro(sb, params.id, h, p.data_registro || new Date().toISOString().slice(0, 10), p.obs ?? null, true);
          return json({ ok: true }, 201);
        }),
    },
  },
});
