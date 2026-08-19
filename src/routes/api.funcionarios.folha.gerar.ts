import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, body } from "@/lib/db.server";

interface FolhaGerar {
  fazenda_id: string;
  mes: number;
  ano: number;
}

export const Route = createFileRoute("/api/funcionarios/folha/gerar")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const payload = await body<FolhaGerar>(request);

          const funcionarios = ok(
            await sb
              .from("funcionarios")
              .select("*")
              .eq("fazenda_id", payload.fazenda_id)
              .eq("ativo", true),
          );

          const folhasCriadas = [];
          for (const func of funcionarios) {
            const salarioBruto = Number(func.salario_base);
            // Desconto simplificado: INSS estimado em 11%
            const descontos = Math.round(salarioBruto * 0.11 * 100) / 100;
            const salarioLiquido = salarioBruto - descontos;

            const existente = ok(
              await sb
                .from("folha_pagamento")
                .select("id")
                .eq("funcionario_id", func.id as string)
                .eq("mes", payload.mes)
                .eq("ano", payload.ano),
            );
            if (existente.length) continue; // Já gerada

            const folha = ok(
              await sb
                .from("folha_pagamento")
                .insert({
                  funcionario_id: func.id,
                  fazenda_id: payload.fazenda_id,
                  mes: payload.mes,
                  ano: payload.ano,
                  salario_bruto: salarioBruto.toFixed(2),
                  descontos: descontos.toFixed(2),
                  salario_liquido: salarioLiquido.toFixed(2),
                  status: "pendente",
                })
                .select(),
            );
            if (folha.length) folhasCriadas.push(folha[0]);
          }

          return json(folhasCriadas, 201);
        }),
    },
  },
});
