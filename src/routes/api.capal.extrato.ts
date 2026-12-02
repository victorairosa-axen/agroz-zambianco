import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle, json, query } from "@/lib/db.server";
import { extratoCapal } from "@/lib/capal-telas.server";

// Extrato CAPAL por matrícula e período, com conferência do saldo (login exigido pelo middleware de /api).
export const Route = createFileRoute("/api/capal/extrato")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => json(await extratoCapal(getSupabase(), query(request)))),
    },
  },
});
