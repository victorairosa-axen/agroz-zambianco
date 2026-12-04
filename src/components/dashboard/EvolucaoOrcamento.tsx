import { useId, useState } from "react";
import { useReducedMotion } from "motion/react";
import { TrendingUp } from "lucide-react";
import {
  Area,
  ComposedChart,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency } from "@/lib/utils";
import { Esqueleto, FaixaDetalhe, Legenda, NumerosDetalhe } from "@/visual";
import { nomeMes, resumoDoMes, rotuloMes, type MesEvolucao } from "./logica";

const COR_ORCADO = "var(--heat-3)";
const COR_GASTO = "var(--accent)";

/** Dica do gráfico: superfície clara, mês por extenso e os dois valores tabulares. */
function Dica({
  active,
  payload,
  label,
}: {
  active?: boolean | undefined;
  payload?: readonly { dataKey?: unknown; value?: unknown }[] | undefined;
  label?: unknown;
}) {
  if (!active || !payload?.length) return null;
  const valor = (chave: string) => Number(payload.find((p) => p.dataKey === chave)?.value ?? 0);
  return (
    <div className="rounded-xl border border-[var(--sup-borda)] bg-surface px-3 py-2 shadow-[0_12px_30px_-12px_rgba(28,25,23,.35)]">
      <p className="texto-micro font-bold uppercase tracking-[.06em] text-ink-3">
        {nomeMes(Number(label))}
      </p>
      <p className="mt-1 flex items-center justify-between gap-4 texto-pequeno text-ink-2">
        Orçado <b className="font-display tabular text-ink">{formatCurrency(valor("orcado"))}</b>
      </p>
      <p className="flex items-center justify-between gap-4 texto-pequeno text-ink-2">
        Gasto <b className="font-display tabular text-ink">{formatCurrency(valor("gasto"))}</b>
      </p>
      <p className="mt-1 texto-micro text-ink-4">Clique para ver o detalhe do mês</p>
    </div>
  );
}

/**
 * Evolução orçamentária (onda 2): gasto em área verde, orçado em linha mais clara.
 * Clicar num mês (no gráfico ou nos botões dos meses) abre a faixa de detalhe logo abaixo,
 * com orçado, gasto, diferença e o acumulado até o mês. Só usa o que a API já devolve.
 */
export function EvolucaoOrcamento({
  dados,
  carregando,
}: {
  dados: MesEvolucao[];
  /** Primeira carga (sem dados ainda). */
  carregando: boolean;
}) {
  const reduzir = useReducedMotion() ?? false;
  const idGradiente = useId().replace(/:/g, "");
  const [mesAberto, setMesAberto] = useState<number | null>(null);
  const resumo = mesAberto === null ? null : resumoDoMes(dados, mesAberto);

  const alternar = (mes: number) => setMesAberto((m) => (m === mes ? null : mes));

  return (
    <div className="flex flex-1 flex-col p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-display texto-corpo font-bold text-ink">
          <span className="sup__icone bg-accent-soft text-accent-ink" aria-hidden>
            <TrendingUp className="h-4 w-4" />
          </span>
          Evolução orçamentária
        </h3>
        <Legenda
          itens={[
            { rotulo: "Orçado", cor: COR_ORCADO },
            { rotulo: "Gasto", cor: COR_GASTO },
          ]}
        />
      </div>

      {carregando ? (
        <div
          className="mt-4 flex min-h-[300px] flex-1 flex-col justify-end gap-3"
          role="status"
          aria-label="Carregando a evolução"
        >
          <Esqueleto altura={220} raio={12} />
          <Esqueleto altura={10} largura="100%" />
        </div>
      ) : dados.length === 0 ? (
        <div className="vazio min-h-[300px] flex-1 justify-center">
          <p className="texto-corpo font-semibold text-ink-2">Sem orçamento ou gasto no período.</p>
          <p className="texto-pequeno text-ink-3">Ajuste os filtros acima.</p>
        </div>
      ) : (
        <>
          <div className="mt-4 h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={dados}
                margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
                onClick={(estado: { activeLabel?: unknown } | null) => {
                  const mes = Number(estado?.activeLabel);
                  if (Number.isFinite(mes) && mes > 0) alternar(mes);
                }}
                style={{ cursor: "pointer" }}
              >
                <defs>
                  <linearGradient id={idGradiente} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="mes" hide scale="band" />
                <YAxis hide domain={[0, "auto"]} />
                {mesAberto !== null ? (
                  <ReferenceArea
                    x1={mesAberto}
                    x2={mesAberto}
                    fill="var(--accent)"
                    fillOpacity={0.08}
                    stroke="none"
                  />
                ) : null}
                <Tooltip
                  content={<Dica />}
                  cursor={{ stroke: "rgba(28,25,23,.18)", strokeDasharray: "3 3" }}
                  isAnimationActive={false}
                />
                <Area
                  name="Gasto"
                  type="monotone"
                  dataKey="gasto"
                  stroke={COR_GASTO}
                  strokeWidth={2.4}
                  fill={`url(#${idGradiente})`}
                  dot={{ r: 3, fill: COR_GASTO, stroke: "#fff", strokeWidth: 1.5 }}
                  activeDot={{ r: 5.5, stroke: "#fff", strokeWidth: 2 }}
                  isAnimationActive={!reduzir}
                  animationDuration={900}
                />
                <Line
                  name="Orçado"
                  type="monotone"
                  dataKey="orcado"
                  stroke={COR_ORCADO}
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  activeDot={{ r: 4.5, stroke: "#fff", strokeWidth: 2 }}
                  isAnimationActive={!reduzir}
                  animationDuration={900}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* eixo dos meses: botões alinhados às colunas do gráfico (acesso por teclado) */}
          <div
            className="mt-1 grid"
            style={{ gridTemplateColumns: `repeat(${dados.length}, minmax(0, 1fr))` }}
            role="group"
            aria-label="Escolher o mês para ver o detalhe"
          >
            {dados.map((m) => {
              const ativo = m.mes === mesAberto;
              return (
                <button
                  key={m.mes}
                  type="button"
                  onClick={() => alternar(m.mes)}
                  aria-pressed={ativo}
                  aria-label={`${nomeMes(m.mes)}: ver detalhe`}
                  className={`mx-auto rounded-full px-1.5 py-0.5 texto-mini font-semibold transition-colors ${
                    ativo
                      ? "bg-accent text-white"
                      : "text-ink-3 hover:bg-accent-soft hover:text-accent-ink"
                  }`}
                >
                  {rotuloMes(m.mes)}
                </button>
              );
            })}
          </div>

          <FaixaDetalhe
            aberta={resumo !== null}
            chave={String(resumo?.mes ?? "")}
            titulo={resumo ? `${nomeMes(resumo.mes)} · orçado e gasto` : ""}
            aoFechar={() => setMesAberto(null)}
          >
            {resumo ? (
              <NumerosDetalhe
                itens={[
                  { rotulo: "Orçado no mês", valor: formatCurrency(resumo.orcado) },
                  { rotulo: "Gasto no mês", valor: formatCurrency(resumo.gasto) },
                  {
                    rotulo: resumo.diferenca >= 0 ? "Sobrou no mês" : "Passou no mês",
                    valor: formatCurrency(Math.abs(resumo.diferenca)),
                    tom: resumo.diferenca >= 0 ? "ok" : "error",
                  },
                  {
                    rotulo: `Gasto acumulado até ${rotuloMes(resumo.mes)}`,
                    valor: formatCurrency(resumo.gastoAcumulado),
                  },
                  {
                    rotulo: `Saldo acumulado até ${rotuloMes(resumo.mes)}`,
                    valor: formatCurrency(resumo.diferencaAcumulada),
                    tom: resumo.diferencaAcumulada >= 0 ? "ok" : "error",
                  },
                ]}
              />
            ) : null}
          </FaixaDetalhe>
        </>
      )}
    </div>
  );
}
