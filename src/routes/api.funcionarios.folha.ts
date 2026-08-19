import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, query } from "@/lib/db.server";

export const Route = createFileRoute("/api/funcionarios/folha")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const p = query(request);
          let q = sb
            .from("folha_pagamento")
            .select("*, funcionarios(nome)")
            .order("created_at", { ascending: false });
          if (p.get("fazenda_id")) q = q.eq("fazenda_id", p.get("fazenda_id")!);
          if (p.get("mes")) q = q.eq("mes", Number(p.get("mes")));
          if (p.get("ano")) q = q.eq("ano", Number(p.get("ano")));
          const rows = ok(await q) as Array<
            Record<string, unknown> & { funcionarios: { nome: string } | null }
          >;
          return json(
            rows.map(({ funcionarios, ...r }) => ({
              ...r,
              funcionario_nome: funcionarios?.nome ?? null,
            })),
          );
        }),
    },
  },
});
