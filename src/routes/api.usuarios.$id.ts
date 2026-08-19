import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, getSupabaseAdmin, json, handle, ok, body, ApiError } from "@/lib/db.server";

interface UsuarioUpdate {
  nome?: string;
  papel?: "admin" | "gestor" | "operador";
  ativo?: boolean;
  senha?: string;
}

export const Route = createFileRoute("/api/usuarios/$id")({
  server: {
    handlers: {
      GET: ({ params }) =>
        handle(async () => {
          const sb = getSupabase();
          const data = ok(await sb.from("perfis").select("*").eq("id", params.id).maybeSingle());
          if (!data) throw new ApiError(404, "Usuário não encontrado");
          return json(data);
        }),
      PATCH: ({ params, request }) =>
        handle(async () => {
          const data = await body<UsuarioUpdate>(request);
          const { senha, ...perfil } = data;
          if (!senha && !Object.keys(perfil).length)
            throw new ApiError(400, "Nenhum campo para atualizar");
          const admin = getSupabaseAdmin();
          if (senha) {
            const { error } = await admin.auth.admin.updateUserById(params.id, {
              password: senha,
            });
            if (error) throw new ApiError(400, error.message);
          }
          if (Object.keys(perfil).length) {
            const rows = ok(await admin.from("perfis").update(perfil).eq("id", params.id).select());
            if (!rows.length) throw new ApiError(404, "Usuário não encontrado");
            return json(rows[0]);
          }
          const atual = ok(
            await admin.from("perfis").select("*").eq("id", params.id).maybeSingle(),
          );
          if (!atual) throw new ApiError(404, "Usuário não encontrado");
          return json(atual);
        }),
      DELETE: ({ params }) =>
        handle(async () => {
          // Desativa o perfil e remove o acesso no Auth (perfil permanece para histórico).
          const admin = getSupabaseAdmin();
          const rows = ok(
            await admin.from("perfis").update({ ativo: false }).eq("id", params.id).select(),
          );
          if (!rows.length) throw new ApiError(404, "Usuário não encontrado");
          const { error } = await admin.auth.admin.deleteUser(params.id, true);
          if (error) throw new ApiError(400, error.message);
          return new Response(null, { status: 204 });
        }),
    },
  },
});
