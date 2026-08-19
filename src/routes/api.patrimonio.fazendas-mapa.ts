import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok } from "@/lib/db.server";

export const Route = createFileRoute("/api/patrimonio/fazendas-mapa")({
  server: {
    handlers: {
      GET: () =>
        handle(async () => {
          const sb = getSupabase();
          const [fazendas, talhoes] = await Promise.all([
            sb.from("fazendas").select("*").order("nome").then(ok),
            sb.from("talhoes").select("*").then(ok),
          ]);
          const porFazenda = new Map<string, unknown[]>();
          for (const t of talhoes) {
            const fid = t.fazenda_id as string;
            if (!porFazenda.has(fid)) porFazenda.set(fid, []);
            porFazenda.get(fid)!.push(t);
          }
          return json(
            fazendas.map((f) => ({ ...f, talhoes: porFazenda.get(f.id as string) ?? [] })),
          );
        }),
    },
  },
});
