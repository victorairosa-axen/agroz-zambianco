import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle } from "@/lib/db.server";
import { matriculasAutorizadas } from "@/lib/importacao.server";

export const Route = createFileRoute("/api/importacao/matriculas")({
  server: {
    handlers: {
      GET: () => handle(async () => json(await matriculasAutorizadas(getSupabase()))),
    },
  },
});
