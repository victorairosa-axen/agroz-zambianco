import { createFileRoute } from "@tanstack/react-router";
import { handle, ApiError } from "@/lib/db.server";

// A importação de planilha CONTABILIDADE_<CULTURA>_SAFRA_<ANO>.xlsx depende do
// parser em Python do sistema original (services/producao_import.py), que cruza
// RESUMO × abas de gleba × COLHEITA × FRETE. Enquanto o parser não for portado,
// a rota responde 501 com a orientação — as grades e a colagem de blocos do
// Excel cobrem a digitação manual.

export const Route = createFileRoute("/api/producao/importar")({
  server: {
    handlers: {
      POST: () =>
        handle(async () => {
          throw new ApiError(
            501,
            "Importação de planilha ainda não disponível neste sistema — lance pelas grades ou cole blocos do Excel (Ctrl+V)",
          );
        }),
    },
  },
});
