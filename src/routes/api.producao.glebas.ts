import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body } from "@/lib/db.server";
import { proximaOrdem } from "@/lib/producao.server";

export const Route = createFileRoute("/api/producao/glebas")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const corpo = await body<Record<string, unknown>>(request);
          corpo["ordem"] = await proximaOrdem(
            sb,
            "producao_glebas",
            "producao_safra_id",
            corpo["producao_safra_id"] as string,
          );
          const rows = ok(await sb.from("producao_glebas").insert(corpo).select());
          return json(rows[0], 201);
        }),
    },
  },
});
