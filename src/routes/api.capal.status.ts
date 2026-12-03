import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, json } from "@/lib/db.server";
import { statusCapal } from "@/lib/capal-telas.server";

// Faixa de matrículas: situação, saldo e a pagar em 30 dias (login exigido pelo middleware de /api).
export const Route = createFileRoute("/api/capal/status")({
  server: {
    handlers: {
      GET: () => handle(async () => json(await statusCapal(getSupabase()))),
    },
  },
});
