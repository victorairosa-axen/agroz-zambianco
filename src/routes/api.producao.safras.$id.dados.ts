import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle } from "@/lib/db.server";
import { dadosSafra } from "@/lib/producao.server";

export const Route = createFileRoute("/api/producao/safras/$id/dados")({
  server: {
    handlers: {
      GET: ({ params }) => handle(() => dadosSafra(getSupabase(), params.id)),
    },
  },
});
