import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, json, handle, ok, query } from "@/lib/db.server";

type Linha = {
  data: string;
  mes: string; // YYYY-MM
  categoria: "combustivel" | "manutencao" | "pecas" | "oleo_lubrificante" | "documentos" | "outros";
  origem: string;
  maquina_id: string | null;
  fazenda_id: string | null;
  valor: number;
  litros: number;
};

const VEICULOS = new Set(["Caminhão", "Utilitário"]);

/** Consolidação de custos operacionais de frota e máquinas com dados reais. */
export const Route = createFileRoute("/api/frota/relatorio")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const p = query(request);
          const ano = p.get("ano");
          const mes = p.get("mes");
          const fazendaId = p.get("fazenda_id");
          const maquinaId = p.get("maquina_id");
          const tipo = p.get("tipo"); // veiculo | maquina | <tipo exato>
          const categoria = p.get("categoria");
          let ini = p.get("data_inicio");
          let fim = p.get("data_fim");
          if (ano) {
            const m = mes ? mes.padStart(2, "0") : null;
            ini = m ? `${ano}-${m}-01` : `${ano}-01-01`;
            fim = m
              ? new Date(Date.UTC(Number(ano), Number(mes), 0)).toISOString().slice(0, 10)
              : `${ano}-12-31`;
          }
          const filtro = <T extends { gte: (c: string, v: string) => T; lte: (c: string, v: string) => T }>(q: T) => {
            let r = q;
            if (ini) r = r.gte("data", ini);
            if (fim) r = r.lte("data", fim);
            return r;
          };

          const [maquinas, abast, manut, compComb, compIns, docs, kms, hors] = await Promise.all([
            sb.from("maquinas").select("id, nome, tipo, fazenda_id, km_atual, horimetro_atual"),
            filtro(sb.from("abastecimentos").select("*")),
            filtro(sb.from("manutencoes").select("*")),
            filtro(sb.from("compras_combustivel").select("*")),
            filtro(sb.from("compras_insumos").select("*")),
            filtro(sb.from("despesas_veiculos").select("*")),
            sb.from("historico_km_maquinas").select("maquina_id, km_registrado, data_registro"),
            sb.from("historico_horimetro_maquinas").select("maquina_id, horimetro, data_registro"),
          ]);
          const maqs = ok(maquinas);
          const maqMap = new Map(maqs.map((m) => [m.id as string, m]));

          const linhas: Linha[] = [];
          const push = (l: Omit<Linha, "mes">) => linhas.push({ ...l, mes: l.data.slice(0, 7) });
          for (const a of ok(abast)) {
            push({ data: a.data, categoria: "combustivel", origem: a.origem === "estoque_proprio" ? "abastecimento_tanque" : "abastecimento_posto", maquina_id: a.maquina_id, fazenda_id: a.fazenda_id, valor: Number(a.valor_total), litros: Number(a.litros) });
          }
          for (const m of ok(manut)) {
            if (Number(m.valor_pecas)) push({ data: m.data, categoria: "pecas", origem: "manutencao", maquina_id: m.maquina_id, fazenda_id: m.fazenda_id, valor: Number(m.valor_pecas), litros: 0 });
            if (Number(m.valor_mao_obra)) push({ data: m.data, categoria: "manutencao", origem: "manutencao", maquina_id: m.maquina_id, fazenda_id: m.fazenda_id, valor: Number(m.valor_mao_obra), litros: 0 });
          }
          for (const c of ok(compComb)) {
            push({ data: c.data, categoria: "combustivel", origem: "compra_combustivel", maquina_id: null, fazenda_id: c.fazenda_id, valor: Number(c.valor_total), litros: Number(c.litros) });
          }
          for (const c of ok(compIns)) {
            const cat = c.categoria === "oleo_lubrificante" ? "oleo_lubrificante" : c.categoria === "pecas" ? "pecas" : "outros";
            push({ data: c.data, categoria: cat, origem: "compra_insumo", maquina_id: c.maquina_id, fazenda_id: c.fazenda_id, valor: Number(c.valor_total), litros: 0 });
          }
          // IPVA, seguro, licenciamento: custo da máquina/veículo (categoria "documentos").
          for (const d of ok(docs)) {
            push({ data: d.data, categoria: "documentos", origem: `documento_${d.tipo}`, maquina_id: d.maquina_id, fazenda_id: d.fazenda_id, valor: Number(d.valor_total), litros: 0 });
          }

          const passaTipo = (id: string | null) => {
            if (!tipo) return true;
            const t = id ? (maqMap.get(id)?.tipo as string | undefined) : undefined;
            if (!t) return false;
            if (tipo === "veiculo") return VEICULOS.has(t);
            if (tipo === "maquina") return !VEICULOS.has(t);
            return t === tipo;
          };
          const filtradas = linhas.filter(
            (l) =>
              (!fazendaId || l.fazenda_id === fazendaId) &&
              (!maquinaId || l.maquina_id === maquinaId) &&
              (!categoria || l.categoria === categoria) &&
              passaTipo(l.maquina_id),
          );

          // Despesa consolidada: abastecimento de tanque próprio já foi contado na compra de combustível.
          const despesa = filtradas.filter((l) => l.origem !== "abastecimento_tanque" || maquinaId);
          const soma = (ls: Linha[]) => Math.round(ls.reduce((s, l) => s + l.valor, 0) * 100) / 100;

          const porCategoria: Record<string, number> = {};
          const porMes: Record<string, Record<string, number>> = {};
          for (const l of despesa) {
            porCategoria[l.categoria] = (porCategoria[l.categoria] ?? 0) + l.valor;
            porMes[l.mes] ??= { total: 0 };
            porMes[l.mes]![l.categoria] = (porMes[l.mes]![l.categoria] ?? 0) + l.valor;
            porMes[l.mes]!["total"]! += l.valor;
          }

          // Leituras (KM/horímetro) no período, por máquina
          const dentro = (d: string) => (!ini || d >= ini) && (!fim || d <= fim);
          const delta = (rows: { maquina_id: string; v: number; d: string }[]) => {
            const g = new Map<string, number[]>();
            for (const r of rows) if (dentro(r.d)) (g.get(r.maquina_id) ?? g.set(r.maquina_id, []).get(r.maquina_id)!).push(r.v);
            const out = new Map<string, number>();
            for (const [k, vs] of g) out.set(k, vs.length > 1 ? Math.max(...vs) - Math.min(...vs) : 0);
            return out;
          };
          const kmPer = delta(ok(kms).map((r) => ({ maquina_id: r.maquina_id, v: Number(r.km_registrado), d: r.data_registro })));
          const hPer = delta(ok(hors).map((r) => ({ maquina_id: r.maquina_id, v: Number(r.horimetro), d: r.data_registro })));

          const porMaquina = maqs
            .filter((m) => (!fazendaId || m.fazenda_id === fazendaId) && (!maquinaId || m.id === maquinaId) && passaTipo(m.id))
            .map((m) => {
              const ls = filtradas.filter((l) => l.maquina_id === m.id);
              const combustivel = soma(ls.filter((l) => l.categoria === "combustivel"));
              const total = soma(ls);
              const km = kmPer.get(m.id) ?? 0;
              const horas = hPer.get(m.id) ?? 0;
              const litros = ls.reduce((s, l) => s + l.litros, 0);
              return {
                maquina_id: m.id,
                nome: m.nome,
                tipo: m.tipo,
                veiculo: VEICULOS.has(m.tipo as string),
                combustivel,
                manutencao: soma(ls.filter((l) => l.categoria === "manutencao")),
                pecas: soma(ls.filter((l) => l.categoria === "pecas")),
                oleo_lubrificante: soma(ls.filter((l) => l.categoria === "oleo_lubrificante")),
                documentos: soma(ls.filter((l) => l.categoria === "documentos")),
                outros: soma(ls.filter((l) => l.categoria === "outros")),
                total,
                litros,
                km_rodados: km,
                horas_trabalhadas: horas,
                km_por_litro: km > 0 && litros > 0 ? km / litros : null,
                litros_por_hora: horas > 0 && litros > 0 ? litros / horas : null,
                custo_por_km: km > 0 ? total / km : null,
                custo_por_hora: horas > 0 ? total / horas : null,
                km_atual: Number(m.km_atual),
                horimetro_atual: Number(m.horimetro_atual ?? 0),
              };
            })
            .filter((m) => m.total > 0 || maquinaId)
            .sort((a, b) => b.total - a.total);

          const meses = Object.keys(porMes).sort();
          const comprasDiesel = ok(compComb).filter((c) => !fazendaId || c.fazenda_id === fazendaId);
          const litrosComprados = comprasDiesel.reduce((s, c) => s + Number(c.litros), 0);
          const valorComprado = comprasDiesel.reduce((s, c) => s + Number(c.valor_total), 0);

          return json({
            periodo: { inicio: ini, fim },
            total: soma(despesa),
            custo_medio_mensal: meses.length ? soma(despesa) / meses.length : 0,
            por_categoria: Object.entries(porCategoria).map(([categoria, valor]) => ({ categoria, valor: Math.round(valor * 100) / 100 })),
            evolucao_mensal: meses.map((mes) => ({ mes, ...porMes[mes] })),
            por_maquina: porMaquina,
            diesel: {
              litros: litrosComprados,
              valor: valorComprado,
              preco_medio: litrosComprados > 0 ? valorComprado / litrosComprados : 0,
            },
          });
        }),
    },
  },
});
