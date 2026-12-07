import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, getSupabaseAdmin, json, handle, ok, ApiError } from "@/lib/db.server";

const BUCKET = "manutencao-anexos";
const MAX_BYTES = 10 * 1024 * 1024;
const TIPOS = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

export const Route = createFileRoute("/api/frota/manutencoes/$id/anexos")({
  server: {
    handlers: {
      GET: ({ params }) =>
        handle(async () => {
          const sb = getSupabase();
          const rows = ok(
            await sb
              .from("manutencao_anexos")
              .select("*")
              .eq("manutencao_id", params.id)
              .order("created_at"),
          ) as { caminho: string }[];
          const comUrl = await Promise.all(
            rows.map(async (r) => {
              const { data } = await getSupabaseAdmin()
                .storage.from(BUCKET)
                .createSignedUrl(r.caminho, 3600);
              return { ...r, url: data?.signedUrl ?? null };
            }),
          );
          return json(comUrl);
        }),
      POST: ({ params, request }) =>
        handle(async () => {
          const sb = getSupabase();
          const man = ok(
            await sb.from("manutencoes").select("id").eq("id", params.id).maybeSingle(),
          );
          if (!man) throw new ApiError(404, "Manutenção não encontrada");
          const fd = await request.formData();
          const arq = fd.get("arquivo");
          if (!(arq instanceof File)) throw new ApiError(422, "Arquivo não enviado");
          if (!TIPOS.has(arq.type))
            throw new ApiError(422, "Tipo não permitido. Envie PDF, JPG, PNG ou WEBP.");
          if (arq.size > MAX_BYTES) throw new ApiError(422, "Arquivo maior que 10 MB");
          const seguro = arq.name.replace(/[^\w.-]+/g, "_").slice(-100);
          const caminho = `${params.id}/${crypto.randomUUID()}-${seguro}`;
          const up = await getSupabaseAdmin()
            .storage.from(BUCKET)
            .upload(caminho, arq, { contentType: arq.type });
          if (up.error) throw new ApiError(500, `Falha no envio: ${up.error.message}`);
          const rows = ok(
            await sb
              .from("manutencao_anexos")
              .insert({
                manutencao_id: params.id,
                nome_arquivo: arq.name,
                caminho,
                tipo_mime: arq.type,
                tamanho_bytes: arq.size,
              })
              .select(),
          );
          return json(rows[0], 201);
        }),
    },
  },
});
