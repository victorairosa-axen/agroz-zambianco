import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, query } from "@/lib/db.server";

export const Route = createFileRoute("/api/nfe")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const p = query(request);
          let q = sb
            .from("nfe_notas")
            .select(
              "chave, nsu, certificado, emitente_cnpj, emitente_nome, valor, dh_emissao, situacao, ciencia_protocolo, ciencia_data, confirmacao_protocolo, confirmacao_data, criado_em",
            )
            .order("dh_emissao", { ascending: false });
          if (p.get("certificado")) q = q.eq("certificado", p.get("certificado")!);
          if (p.get("situacao")) q = q.eq("situacao", p.get("situacao")!);
          if (p.get("data_inicio")) q = q.gte("dh_emissao", p.get("data_inicio")!);
          if (p.get("data_fim")) q = q.lte("dh_emissao", `${p.get("data_fim")!}T23:59:59`);
          const busca = p.get("q");
          if (busca) q = q.or(`emitente_nome.ilike.%${busca}%,chave.ilike.%${busca}%`);
          return json(ok(await q));
        }),
    },
  },
});
