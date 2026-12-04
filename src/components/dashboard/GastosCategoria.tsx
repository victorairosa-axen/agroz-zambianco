import { PieChart as PieChartIcon } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { Donut, Esqueleto, NumeroAnimado } from "@/visual";
import { participacoes } from "./logica";

// Tons de verde da marca, do mais forte ao mais claro; o resto em neutro.
const CORES = [
  "var(--heat-4)",
  "var(--accent)",
  "var(--heat-3)",
  "var(--heat-2)",
  "var(--heat-1)",
  "var(--ink-4)",
];
const MAX_FATIAS = 6;

/**
 * Gastos por categoria (onda 2): rosca própria (sem Recharts) com o total no centro
 * e a lista das categorias com valor e participação. Acima de seis, as menores viram "Outras".
 */
export function GastosCategoria({
  dados,
  carregando,
}: {
  dados: { categoria: string; valor: number }[] | undefined;
  carregando: boolean;
}) {
  const positivos = (dados ?? [])
    .map((c) => ({ categoria: c.categoria, valor: Number(c.valor) }))
    .filter((c) => Number.isFinite(c.valor) && c.valor > 0)
    .sort((a, b) => b.valor - a.valor);
  const fatias =
    positivos.length > MAX_FATIAS
      ? [
          ...positivos.slice(0, MAX_FATIAS - 1),
          {
            categoria: "Outras",
            valor: positivos.slice(MAX_FATIAS - 1).reduce((t, c) => t + c.valor, 0),
          },
        ]
      : positivos;
  const total = fatias.reduce((t, c) => t + c.valor, 0);
  const pcts = participacoes(fatias.map((f) => f.valor));
  const segmentos = fatias.map((f, i) => ({
    rotulo: f.categoria,
    valor: f.valor,
    cor: CORES[i] ?? "var(--ink-4)",
  }));

  return (
    <div className="flex flex-1 flex-col p-5">
      <h3 className="flex items-center gap-2 font-display texto-corpo font-bold text-ink">
        <span className="sup__icone bg-accent-soft text-accent-ink" aria-hidden>
          <PieChartIcon className="h-4 w-4" />
        </span>
        Gastos por categoria
      </h3>

      {carregando ? (
        <div
          className="flex flex-1 flex-col items-center justify-center gap-4 py-4"
          role="status"
          aria-label="Carregando os gastos por categoria"
        >
          <Esqueleto altura={176} largura={176} raio={999} />
          <div className="w-full space-y-2">
            <Esqueleto altura={10} />
            <Esqueleto altura={10} largura="80%" />
            <Esqueleto altura={10} largura="65%" />
          </div>
        </div>
      ) : fatias.length === 0 ? (
        <div className="vazio flex-1 justify-center">
          <span className="vazio__icone bg-surface-sunk text-ink-4" aria-hidden>
            <PieChartIcon className="h-5 w-5" />
          </span>
          <p className="texto-corpo font-semibold text-ink-2">
            {dados && dados.length > 0
              ? "Todas as categorias estão zeradas"
              : "Nenhum dado por categoria"}
          </p>
        </div>
      ) : (
        <>
          <div className="flex justify-center py-4">
            <Donut
              segmentos={segmentos}
              tamanho={176}
              espessura={22}
              rotulo={`Gastos por categoria: ${segmentos
                .map((s, i) => `${s.rotulo} ${(pcts[i] ?? 0).toFixed(1).replace(".", ",")}%`)
                .join(", ")}`}
              centro={
                <span className="leading-tight">
                  <span className="block texto-micro font-bold uppercase tracking-[.06em] text-ink-3">
                    Total
                  </span>
                  <span className="block texto-medio font-bold text-ink">
                    <NumeroAnimado valor={total} formato="moeda" />
                  </span>
                </span>
              }
            />
          </div>
          <ul className="mt-auto space-y-1.5">
            {segmentos.map((s, i) => (
              <li
                key={s.rotulo}
                className="grid grid-cols-[10px_minmax(0,1fr)_auto_3.5rem] items-center gap-2 texto-pequeno"
              >
                <span className="legenda__marca" style={{ background: s.cor }} aria-hidden />
                <span className="truncate text-ink-2" title={s.rotulo}>
                  {s.rotulo}
                </span>
                <span className="font-display tabular font-semibold text-ink">
                  {formatCurrency(s.valor)}
                </span>
                <span className="text-right tabular text-ink-3">
                  {(pcts[i] ?? 0).toLocaleString("pt-BR", {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}
                  %
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
