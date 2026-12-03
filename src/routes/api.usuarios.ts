import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, getSupabaseAdmin, json, handle, ok, body, ApiError } from "@/lib/db.server";
import { exigirPapel } from "@/lib/auth.server";
import { papelValido } from "@/lib/auth/perfis";

interface UsuarioCreate {
  nome: string;
  email: string;
  senha: string;
  papel?: "admin" | "gestor" | "operador";
}

export const Route = createFileRoute("/api/usuarios")({
  server: {
    handlers: {
      GET: () =>
        handle(async () => {
          const sb = getSupabase();
          return json(ok(await sb.from("perfis").select("*").order("nome")));
        }),
      POST: ({ request }) =>
        handle(async () => {
          await exigirPapel(request, ["admin"]);
          const data = await body<UsuarioCreate>(request);
          if (!data.nome || !data.email || !data.senha)
            throw new ApiError(400, "nome, email e senha são obrigatórios");
          const papel = data.papel ?? "operador";
          if (!papelValido(papel)) throw new ApiError(400, "Papel inválido");
          const admin = getSupabaseAdmin();
          // o papel não vai no metadado: o gatilho cria o perfil como operador inativo
          // (migration 20261203120000) e só esta rota, de admin, define papel e acesso
          const { data: created, error } = await admin.auth.admin.createUser({
            email: data.email,
            password: data.senha,
            email_confirm: true,
            user_metadata: { nome: data.nome },
          });
          if (error) throw new ApiError(400, error.message);
          const perfil = ok(
            await admin
              .from("perfis")
              .update({ nome: data.nome, papel, ativo: true })
              .eq("id", created.user.id)
              .select()
              .maybeSingle(),
          );
          return json(perfil ?? { id: created.user.id, email: data.email }, 201);
        }),
    },
  },
});
