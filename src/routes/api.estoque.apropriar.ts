import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body, ApiError } from "@/lib/db.server";
import { criarTravaDeEnvio } from "@/lib/chaveEnvio";

/** R32: a mesma apropriação (mesma chave da tela) não baixa o estoque duas vezes. */
const trava = criarTravaDeEnvio();

interface ApropriarPayload {
  estoque_insumo_id?: string;
  // Forma alternativa usada pela tela de estoque: resolve o registro de
  // estoque a partir de fazenda + insumo (+ talhão opcional)
  fazenda_id?: string;
  insumo_id?: string;
  talhao_id?: string | null;
  quantidade: number;
  data_movimentacao?: string | null;
  obs?: string | null;
  /** Gerada pela tela, uma por apropriação. Opcional (clientes antigos não mandam). */
  chave_envio?: string;
}

export const Route = createFileRoute("/api/estoque/apropriar")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const payload = await body<ApropriarPayload>(request);
          const quantidade = Number(payload.quantidade);
          if (!Number.isFinite(quantidade) || quantidade <= 0) {
            throw new ApiError(422, "Quantidade inválida");
          }
          if (!trava.reservar(payload.chave_envio)) {
            throw new ApiError(
              409,
              "Esta chave de apropriação já foi usada. Atualize o estoque antes de reenviar.",
            );
          }
          try {
            const resposta = await apropriar();
            trava.concluir(payload.chave_envio);
            return resposta;
          } catch (e) {
            // O erro pode ocorrer depois da baixa. Consome a chave para impedir duplicidade;
            // após atualizar a tela, uma nova tentativa gera outra chave.
            trava.concluir(payload.chave_envio);
            throw e;
          }

          async function apropriar() {
            let estoqueId = payload.estoque_insumo_id ?? null;
            if (!estoqueId) {
              if (!payload.fazenda_id || !payload.insumo_id) {
                throw new ApiError(422, "Informe estoque_insumo_id ou fazenda_id + insumo_id");
              }
              let q = sb
                .from("estoque_insumos")
                .select("id")
                .eq("fazenda_id", payload.fazenda_id)
                .eq("insumo_id", payload.insumo_id);
              q = payload.talhao_id
                ? q.eq("talhao_id", payload.talhao_id)
                : q.is("talhao_id", null);
              const achado = ok(await q.limit(1));
              if (achado.length) {
                estoqueId = achado[0]!.id as string;
              } else {
                // Sem estoque no talhão: usar o estoque geral da fazenda
                const geral = ok(
                  await sb
                    .from("estoque_insumos")
                    .select("id")
                    .eq("fazenda_id", payload.fazenda_id)
                    .eq("insumo_id", payload.insumo_id)
                    .is("talhao_id", null)
                    .limit(1),
                );
                if (!geral.length) {
                  throw new ApiError(
                    404,
                    "Estoque de insumo não encontrado para esta fazenda. Valide uma nota fiscal para dar entrada no estoque.",
                  );
                }
                estoqueId = geral[0]!.id as string;
              }
            }

            const estoque = ok(
              await sb.from("estoque_insumos").select("*").eq("id", estoqueId).maybeSingle(),
            );
            if (!estoque) throw new ApiError(404, "Estoque de insumo não encontrado");

            const insumo = ok(
              await sb
                .from("insumos")
                .select("preco_unitario")
                .eq("id", estoque.insumo_id as string)
                .maybeSingle(),
            );
            const preco = Number(insumo?.preco_unitario ?? 0);
            const valorTotal = quantidade * preco;

            const novaQtdEstoque = Number(estoque.quantidade_estoque) - quantidade;
            const novaQtdConsumida = Number(estoque.quantidade_consumida) + quantidade;

            ok(
              await sb
                .from("estoque_insumos")
                .update({
                  quantidade_estoque: String(novaQtdEstoque),
                  quantidade_consumida: String(novaQtdConsumida),
                })
                .eq("id", estoqueId)
                .select(),
            );

            const mov = ok(
              await sb
                .from("movimentacoes_insumos")
                .insert({
                  estoque_insumo_id: estoqueId,
                  tipo: "apropriacao",
                  quantidade: String(quantidade),
                  valor_unitario: String(preco),
                  valor_total: String(valorTotal),
                  data_movimentacao:
                    payload.data_movimentacao ?? new Date().toISOString().slice(0, 10),
                  obs: payload.obs ?? null,
                })
                .select(),
            );

            return json({
              movimentacao: mov[0] ?? null,
              alerta_estouro: novaQtdConsumida > Number(estoque.quantidade_orcada),
              quantidade_estoque_atual: novaQtdEstoque,
              quantidade_consumida_atual: novaQtdConsumida,
            });
          }
        }),
    },
  },
});
