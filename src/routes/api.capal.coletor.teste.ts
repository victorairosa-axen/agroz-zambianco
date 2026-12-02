import { createFileRoute } from "@tanstack/react-router";
import { body, handle, json } from "@/lib/db.server";
import { clienteServicoCapal, exigirTokenColetor, registrarTeste } from "@/lib/capal.server";

// Resultado do "Testar acesso" pedido na tela Ajustes › Contas CAPAL.
export const Route = createFileRoute("/api/capal/coletor/teste")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          exigirTokenColetor(request);
          const entrada = await body<{ matricula?: unknown; ok?: unknown; erro?: unknown }>(
            request,
          );
          return json(await registrarTeste(clienteServicoCapal(), entrada));
        }),
    },
  },
});
