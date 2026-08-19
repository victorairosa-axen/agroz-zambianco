import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, query, ApiError } from "@/lib/db.server";
import { aplicarRegras, linhasDoArquivo } from "@/lib/fluxo.server";

export const Route = createFileRoute("/api/financeiro/fluxo/importar")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          const contaId = query(request).get("conta_id");
          const form = await request.formData();
          const file = form.get("file");
          if (!(file instanceof File)) throw new ApiError(400, "Arquivo não enviado");
          if (file.size > 20 * 1024 * 1024) throw new ApiError(413, "Arquivo acima de 20 MB");

          const conteudo = new Uint8Array(await file.arrayBuffer());
          const linhas = linhasDoArquivo(file.name || "arquivo", conteudo);
          if (!linhas.length) throw new ApiError(422, "Nenhuma transação reconhecida no arquivo");

          const sb = getSupabase();
          const regras = ok(
            await sb.from("regras_classificacao").select("*").order("prioridade"),
          ) as { contem: string; categoria: string }[];
          const categoriasValidas = new Set(
            ok(await sb.from("categorias_extrato").select("nome")).map((c) => c.nome as string),
          );
          for (const linha of linhas) {
            if (linha.categoria && !categoriasValidas.has(linha.categoria)) {
              linha.observacao =
                `${linha.observacao ?? ""} [categoria original: ${linha.categoria}]`.trim();
              linha.categoria = null;
            }
          }
          const auto = aplicarRegras(linhas, regras);

          const imp = ok(
            await sb
              .from("importacoes")
              .insert({
                tipo: "extrato_csv",
                arquivo_nome: file.name,
                total_registros: linhas.length,
                detalhes: {
                  origem: "fluxo",
                  classificadas_auto: auto,
                  conta_id: contaId,
                  data: new Date().toISOString(),
                },
              })
              .select(),
          )[0]!;

          const inseridas = ok(
            await sb
              .from("extrato_lancamentos")
              .insert(
                linhas.map((linha) => ({
                  ...linha,
                  valor: String(linha.valor),
                  conta_id: contaId,
                  origem: "importacao",
                  importacao_id: imp.id,
                })),
              )
              .select(),
          );
          const semCategoria = inseridas.filter((r) => !r.categoria).length;
          ok(
            await sb
              .from("importacoes")
              .update({ importados: inseridas.length })
              .eq("id", imp.id as string)
              .select(),
          );

          return json(
            {
              importacao_id: imp.id,
              arquivo: file.name,
              linhas: linhas.length,
              importadas: inseridas.length,
              classificadas_automaticamente: auto,
              sem_categoria: semCategoria,
            },
            201,
          );
        }),
    },
  },
});
