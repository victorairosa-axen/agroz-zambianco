import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, getSupabaseAdmin, json, handle, ok, body, ApiError } from "@/lib/db.server";
import { exigirPapel, exigirUsuario } from "@/lib/auth.server";
import { mudancaPermitida, tiraAdmin } from "@/lib/auth/perfis";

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
          const { senha, ...dados } = data;
          // admin altera nome, papel e acesso de qualquer usuário; os demais só o
          // próprio nome e a própria senha; nenhuma outra coluna (src/lib/auth/perfis.ts)
          const quem = await exigirUsuario(request);
          const mudanca = mudancaPermitida(quem, params.id, dados);
          if (!mudanca.ok) throw new ApiError(mudanca.status, mudanca.detalhe);
          const perfil = mudanca.campos;
          if (senha !== undefined && quem.papel !== "admin" && quem.id !== params.id)
            throw new ApiError(403, "Ação permitida só para: admin");
          if (!senha && !Object.keys(perfil).length)
            throw new ApiError(400, "Nenhum campo para atualizar");
          const admin = getSupabaseAdmin();
          if (perfil.papel !== undefined || perfil.ativo !== undefined) {
            // não deixa o sistema sem nenhum admin ativo
            const alvo = ok(
              await admin.from("perfis").select("papel, ativo").eq("id", params.id).maybeSingle(),
            );
            if (alvo && tiraAdmin(alvo as { papel: string; ativo: boolean }, perfil)) {
              const { count, error: eConta } = await admin
                .from("perfis")
                .select("id", { count: "exact", head: true })
                .eq("papel", "admin")
                .eq("ativo", true)
                .neq("id", params.id);
              if (eConta) throw new ApiError(500, eConta.message);
              if (!count)
                throw new ApiError(409, "Este é o último admin ativo: promova outro antes");
            }
          }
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
      DELETE: ({ params, request }) =>
        handle(async () => {
          const quem = await exigirPapel(request, ["admin"]);
          if (quem.id === params.id)
            throw new ApiError(409, "Não é possível remover o próprio acesso");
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
