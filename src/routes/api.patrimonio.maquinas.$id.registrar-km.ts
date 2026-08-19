import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";

interface RegistrarKm {
  km_registrado: number;
  data_registro?: string | null;
  obs?: string | null;
}

export const Route = createFileRoute("/api/patrimonio/maquinas/$id/registrar-km")({
  server: {
    handlers: {
      POST: ({ params, request }) =>
        handle(async () => {
          const sb = getSupabase();
          const payload = await body<RegistrarKm>(request);
          const dataRegistro = payload.data_registro ?? new Date().toISOString().slice(0, 10);

          const maquina = ok(
            await sb.from("maquinas").select("*").eq("id", params.id).maybeSingle(),
          );
          if (!maquina) throw new ApiError(404, "Máquina não encontrada");

          ok(
            await sb
              .from("historico_km_maquinas")
              .insert({
                maquina_id: params.id,
                km_registrado: String(payload.km_registrado),
                data_registro: dataRegistro,
                obs: payload.obs ?? null,
              })
              .select(),
          );

          // valor_atual = valor_inicial * (1 - dep%/100) ^ (km / intervalo_km)
          const novoKm = Number(payload.km_registrado);
          const valorInicial = Number(maquina.valor_inicial);
          const depPct = Number(maquina.depreciacao_percentual);
          const depIntervalo = Number(maquina.depreciacao_intervalo_km);
          const novoValor =
            depIntervalo > 0 && depPct > 0
              ? valorInicial * Math.pow(1 - depPct / 100, novoKm / depIntervalo)
              : valorInicial;
          const valorArredondado = Math.round(novoValor * 100) / 100;

          ok(
            await sb
              .from("maquinas")
              .update({ km_atual: String(novoKm), valor_atual: valorArredondado.toFixed(2) })
              .eq("id", params.id)
              .select(),
          );

          return json({ km_atual: novoKm, valor_atual: valorArredondado });
        }),
    },
  },
});
