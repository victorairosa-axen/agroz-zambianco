import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, json } from "@/lib/db.server";
import { pedirTeste } from "@/lib/capal.server";

// "Testar acesso": o coletor atende no próximo `testar-pendentes`.
// Sem trava por papel (R28): o middleware já exige login e perfil ativo, e quem
// cadastra a conta também pode pedir o teste.
export const Route = createFileRoute("/api/capal/contas/$matricula/testar")({
  server: {
    handlers: {
      POST: ({ params }) =>
        handle(async () => json(await pedirTeste(getSupabase(), params.matricula))),
    },
  },
});
