import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";

interface ItemNota {
  descricao?: string;
  nome_insumo?: string;
  quantidade?: number;
  unidade?: string;
  valor_unitario?: number;
  valor_total?: number;
}

export const Route = createFileRoute("/api/financeiro/notas-fiscais/$id/validar")({
  server: {
    handlers: {
      POST: ({ params, request }) =>
        handle(async () => {
          const sb = getSupabase();
          const payload = await body<{ extraido_json: Record<string, unknown> }>(request);

          const rows = ok(
            await sb
              .from("notas_fiscais")
              .update({ extraido_json: payload.extraido_json, validado: true })
              .eq("id", params.id)
              .select(),
          );
          if (!rows.length) throw new ApiError(404, "Nota fiscal não encontrada");

          const fazendaId = payload.extraido_json["fazenda_id"] as string | undefined;
          const itens = (payload.extraido_json["itens"] as ItemNota[] | undefined) ?? [];

          if (fazendaId && itens.length) {
            for (const item of itens) {
              const descricao = item.descricao || item.nome_insumo || "";
              const quantidade = Number(item.quantidade ?? 0);
              const valorUnitario = Number(item.valor_unitario ?? 0);
              const valorTotal = Number(item.valor_total ?? 0);
              if (!descricao || quantidade <= 0) continue;

              // Buscar insumo pelo nome (case-insensitive); criar se não existir
              const insumoRes = ok(
                await sb
                  .from("insumos")
                  .select("id, preco_unitario")
                  .ilike("nome", `%${descricao}%`)
                  .limit(1),
              );
              let insumoId: string;
              if (insumoRes.length) {
                insumoId = insumoRes[0]!.id as string;
              } else {
                const catRes = ok(
                  await sb
                    .from("categorias_despesa")
                    .select("id")
                    .ilike("nome", "%outros%")
                    .limit(1),
                );
                const catId = catRes[0]?.id;
                if (!catId) continue;
                const novoInsumo = ok(
                  await sb
                    .from("insumos")
                    .insert({
                      nome: descricao,
                      unidade_medida: item.unidade || "un",
                      categoria_id: catId,
                      preco_unitario: String(valorUnitario),
                    })
                    .select(),
                );
                if (!novoInsumo.length) continue;
                insumoId = novoInsumo[0]!.id as string;
              }

              // Buscar ou criar estoque geral da fazenda (sem talhão)
              const estoqueRes = ok(
                await sb
                  .from("estoque_insumos")
                  .select("id, quantidade_estoque")
                  .eq("fazenda_id", fazendaId)
                  .eq("insumo_id", insumoId)
                  .is("talhao_id", null)
                  .limit(1),
              );
              let estoqueId: string;
              if (estoqueRes.length) {
                estoqueId = estoqueRes[0]!.id as string;
                const novaQtd = Number(estoqueRes[0]!.quantidade_estoque ?? 0) + quantidade;
                ok(
                  await sb
                    .from("estoque_insumos")
                    .update({
                      quantidade_estoque: String(novaQtd),
                      updated_at: new Date().toISOString(),
                    })
                    .eq("id", estoqueId)
                    .select(),
                );
              } else {
                const novoEstoque = ok(
                  await sb
                    .from("estoque_insumos")
                    .insert({
                      fazenda_id: fazendaId,
                      insumo_id: insumoId,
                      quantidade_estoque: String(quantidade),
                      quantidade_orcada: String(quantidade),
                      quantidade_consumida: "0",
                    })
                    .select(),
                );
                if (!novoEstoque.length) continue;
                estoqueId = novoEstoque[0]!.id as string;
              }

              ok(
                await sb
                  .from("movimentacoes_insumos")
                  .insert({
                    estoque_insumo_id: estoqueId,
                    tipo: "entrada",
                    quantidade: String(quantidade),
                    valor_unitario: String(valorUnitario),
                    valor_total: String(valorTotal),
                    data_movimentacao: new Date().toISOString().slice(0, 10),
                    obs: `Entrada via NF ${params.id.slice(0, 8)}`,
                  })
                  .select(),
              );
            }
          }

          return json(rows[0]);
        }),
    },
  },
});
