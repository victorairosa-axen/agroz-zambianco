import { createFileRoute } from "@tanstack/react-router";
import { body, handle, json } from "@/lib/db.server";
import { clienteServicoCapal, exigirTokenColetor, sincronizarCapal } from "@/lib/capal.server";

// Recebe o lote de uma matrícula do coletor CAPAL (scripts/capal). Token próprio, sem login.
export const Route = createFileRoute("/api/capal/sincronizar")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          exigirTokenColetor(request);
          const lote = await body<unknown>(request);
          return json(await sincronizarCapal(clienteServicoCapal(), lote));
        }),
    },
  },
});
