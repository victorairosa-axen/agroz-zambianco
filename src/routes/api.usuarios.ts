import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, getSupabaseAdmin, json, handle, ok, body, ApiError } from "@/lib/db.server";
import { exigirPapel } from "@/lib/auth.server";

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
          const admin = getSupabaseAdmin();
          const { data: created, error } = await admin.auth.admin.createUser({
            email: data.email,
            password: data.senha,
            email_confirm: true,
            user_metadata: { nome: data.nome, papel: data.papel ?? "operador" },
          });
          if (error) throw new ApiError(400, error.message);
          // O trigger on_auth_user_created cria o perfil; devolve a linha criada.
          const perfil = ok(
            await admin.from("perfis").select("*").eq("id", created.user.id).maybeSingle(),
          );
          return json(perfil ?? { id: created.user.id, email: data.email }, 201);
        }),
    },
  },
});
