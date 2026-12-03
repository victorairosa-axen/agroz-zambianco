import { createFileRoute } from "@tanstack/react-router";
import { handle, json } from "@/lib/db.server";
import { chaveAtual } from "@/lib/capal.server";

// Chave pública do coletor: o navegador cifra a senha com ela antes de enviar.
export const Route = createFileRoute("/api/capal/chave-publica")({
  server: {
    handlers: {
      GET: () => handle(async () => json(await chaveAtual())),
    },
  },
});
