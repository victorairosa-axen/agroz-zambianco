import { createFileRoute } from "@tanstack/react-router";
import { handle, json } from "@/lib/db.server";
import { clienteServicoCapal, contasParaColetor, exigirTokenColetor } from "@/lib/capal.server";

// Contas para o coletor CAPAL. A senha vai cifrada; só a máquina do coletor a abre.
export const Route = createFileRoute("/api/capal/coletor/contas")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          exigirTokenColetor(request);
          return json(await contasParaColetor(clienteServicoCapal()));
        }),
    },
  },
});
