import { motion } from "motion/react";
import { useId, type ReactNode } from "react";
import { MOLA, MOLA_SUAVE, escalonar } from "./movimento";

// Gráficos leves em SVG/CSS (referência: ObraOS `visual/graficos` e `components/charts`), na paleta da Hive.
// Os gráficos grandes continuam no Recharts; estes servem para cartões, linhas de tabela e resumos.

export type Tom = "neutro" | "accent" | "ok" | "warn" | "error" | "info" | "ia";

const COR: Record<Tom, string> = {
  neutro: "var(--ink-4)",
  accent: "var(--accent)",
  ok: "var(--ok)",
  warn: "var(--warn)",
  error: "var(--error)",
  info: "var(--info)",
  ia: "var(--ia)",
};

export function Legenda({ itens }: { itens: readonly { rotulo: string; cor: string }[] }) {
  return (
    <ul className="legenda">
      {itens.map((i) => (
        <li key={i.rotulo}>
          <span className="legenda__marca" style={{ background: i.cor }} aria-hidden />
          {i.rotulo}
        </li>
      ))}
    </ul>
  );
}

/** Barra de progresso 0–100 que cresce com mola. */
export function BarraProgresso({
  valor,
  tom = "accent",
  altura = 8,
  rotulo,
}: {
  valor: number;
  tom?: Tom | undefined;
  altura?: number | undefined;
  rotulo?: string | undefined;
}) {
  const v = Math.max(0, Math.min(100, Number.isFinite(valor) ? valor : 0));
  return (
    <div
      className="trilho"
      style={{ height: altura }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
      aria-label={rotulo}
    >
      <motion.div
        className="trilho__barra"
        style={{ background: COR[tom] }}
        initial={{ width: 0 }}
        animate={{ width: `${v}%` }}
        transition={MOLA_SUAVE}
      />
    </div>
  );
}

/** Selo de situação: pílula com ponto colorido. Para 1 ou 2 estados (mais que isso, use EtapasCompactas). */
export function Selo({
  tom = "neutro",
  children,
  title,
}: {
  tom?: Tom | undefined;
  children: ReactNode;
  title?: string | undefined;
}) {
  return (
    <span className={`selo selo--${tom}`} title={title}>
      <span className="selo__ponto" aria-hidden />
      {children}
    </span>
  );
}

export type SegmentoFaixa = {
  chave: string;
  rotulo: string;
  valor: number;
  cor: string;
  claro?: boolean | undefined;
};

/** Segmentos empilhados em % com marcador opcional (porte do ObraOS). Passou de 100%: escala até o total e linha nos 100%. */
export function MedidorFaixa({
  segmentos,
  marcador,
  altura = 8,
  rotulo,
}: {
  segmentos: readonly SegmentoFaixa[];
  marcador?: { valor: number | null; cor: string; rotulo: string } | undefined;
  altura?: number | undefined;
  rotulo?: string | undefined;
}) {
  const positivos = segmentos.map((s) => ({
    ...s,
    valor: Math.max(0, Number.isFinite(s.valor) ? s.valor : 0),
  }));
  const total = positivos.reduce((t, s) => t + s.valor, 0);
  const escala = Math.max(100, total, marcador?.valor ?? 0);
  const passou = total > 100.0001;
  const pct = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
  const descricao =
    rotulo ??
    [
      ...positivos.map((s) => `${s.rotulo} ${pct(s.valor)}`),
      marcador?.valor != null ? `${marcador.rotulo} ${pct(marcador.valor)}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
  const inicios = positivos.map((_, i) => positivos.slice(0, i).reduce((t, s) => t + s.valor, 0));
  return (
    <div
      role="img"
      aria-label={descricao}
      title={descricao}
      className="trilho relative"
      style={{ height: altura }}
    >
      {positivos.map((s, i) => {
        const esquerda = ((inicios[i] ?? 0) / escala) * 100;
        return (
          <motion.div
            key={s.chave}
            className="absolute inset-y-0"
            style={{
              left: `${esquerda}%`,
              background: passou ? "var(--error)" : s.cor,
              opacity: s.claro ? 0.45 : 1,
            }}
            initial={{ width: 0 }}
            animate={{ width: `${(s.valor / escala) * 100}%` }}
            transition={{ ...MOLA_SUAVE, delay: escalonar(i, 0.06, 0) }}
          />
        );
      })}
      {passou ? (
        <div
          aria-hidden
          className="absolute -inset-y-0.5 w-0.5 rounded bg-ink"
          style={{ left: `${(100 / escala) * 100}%` }}
        />
      ) : null}
      {marcador?.valor != null ? (
        <motion.div
          aria-hidden
          className="medidor__marcador"
          style={{ background: marcador.cor }}
          initial={{ left: "0%" }}
          animate={{ left: `calc(${(Math.max(0, marcador.valor) / escala) * 100}% - 1.5px)` }}
          transition={MOLA}
        />
      ) : null}
    </div>
  );
}

/** Mini-gráfico de tendência (área suave + linha que se desenha). */
export function Spark({
  valores,
  cor = "var(--accent)",
  altura = 32,
  rotulo,
}: {
  valores: number[];
  cor?: string | undefined;
  altura?: number | undefined;
  rotulo?: string | undefined;
}) {
  const id = useId();
  if (valores.length < 2) return null;
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const faixa = max - min || 1;
  const w = 200;
  const passo = w / (valores.length - 1);
  const pts = valores.map(
    (v, i) => [i * passo, altura - ((v - min) / faixa) * (altura - 4) - 2] as const,
  );
  const linha = pts
    .map(([x, y], i) => `${i ? "L" : "M"} ${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  return (
    <svg
      viewBox={`0 0 ${w} ${altura}`}
      preserveAspectRatio="none"
      style={{ width: "100%", height: altura, display: "block" }}
      role={rotulo ? "img" : undefined}
      aria-label={rotulo}
      aria-hidden={rotulo ? undefined : true}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={cor} stopOpacity="0.2" />
          <stop offset="100%" stopColor={cor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <motion.path
        d={`${linha} L ${w} ${altura} L 0 ${altura} Z`}
        fill={`url(#${id})`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6, delay: 0.25 }}
      />
      <motion.path
        d={linha}
        fill="none"
        stroke={cor}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}

export type ItemBarra = {
  rotulo: string;
  valor: number;
  marcadores?: { valor: number; rotulo: string; cor?: string }[] | undefined;
};

/** Ranking em barras horizontais com trilho e marcadores (ex.: meta), número tabular à direita. */
export function BarsH({
  itens,
  maximo,
  formatar = (v) => v.toLocaleString("pt-BR"),
  tom = "accent",
}: {
  itens: ItemBarra[];
  maximo?: number | undefined;
  formatar?: ((v: number) => string) | undefined;
  tom?: Tom | undefined;
}) {
  const m =
    maximo ??
    Math.max(1, ...itens.flatMap((i) => [i.valor, ...(i.marcadores ?? []).map((k) => k.valor)]));
  return (
    <ul className="barsh">
      {itens.map((it, i) => (
        <li key={it.rotulo} className="barsh__linha">
          <span className="barsh__rotulo" title={it.rotulo}>
            {it.rotulo}
          </span>
          <span className="trilho relative" style={{ height: 10 }}>
            <motion.span
              className="trilho__barra block"
              style={{ background: COR[tom] }}
              initial={{ width: 0 }}
              animate={{ width: `${(it.valor / m) * 100}%` }}
              transition={{ ...MOLA_SUAVE, delay: escalonar(i, 0.05, 0.05) }}
            />
            {(it.marcadores ?? []).map((k) => (
              <span
                key={k.rotulo}
                className="medidor__marcador"
                title={`${k.rotulo}: ${formatar(k.valor)}`}
                style={{
                  left: `calc(${(k.valor / m) * 100}% - 1.5px)`,
                  background: k.cor ?? "var(--ink)",
                }}
              />
            ))}
          </span>
          <span className="barsh__valor tabular">{formatar(it.valor)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Faixa de calor (ex.: atraso por dia, atendimentos por hora): 5 tons do laranja da marca. */
export function HeatStrip({
  valores,
  rotulos,
  rotulo,
  altura = 28,
}: {
  valores: number[];
  rotulos?: string[] | undefined;
  rotulo: string;
  altura?: number | undefined;
}) {
  const max = Math.max(1, ...valores);
  const tom = (v: number) => {
    if (v <= 0) return "var(--heat-0)";
    const t = v / max;
    return t < 0.25
      ? "var(--heat-1)"
      : t < 0.5
        ? "var(--heat-2)"
        : t < 0.75
          ? "var(--heat-3)"
          : "var(--heat-4)";
  };
  return (
    <div
      role="img"
      aria-label={rotulo}
      className="heat"
      style={{ gridTemplateColumns: `repeat(${valores.length}, 1fr)` }}
    >
      {valores.map((v, i) => (
        <motion.span
          key={i}
          className="heat__celula"
          title={`${rotulos?.[i] ?? i + 1}: ${v.toLocaleString("pt-BR")}`}
          style={{ height: altura, background: tom(v) }}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...MOLA, delay: escalonar(i, 0.012, 0.05) }}
        />
      ))}
    </div>
  );
}

/** Rosca com segmentos que se desenham em sequência e um texto no centro. */
export function Donut({
  segmentos,
  centro,
  tamanho = 120,
  espessura = 14,
  rotulo,
}: {
  segmentos: { rotulo: string; valor: number; cor: string }[];
  centro?: ReactNode | undefined;
  tamanho?: number | undefined;
  espessura?: number | undefined;
  rotulo: string;
}) {
  const total = segmentos.reduce((t, s) => t + Math.max(0, s.valor), 0) || 1;
  const r = (tamanho - espessura) / 2;
  const c = 2 * Math.PI * r;
  const fracoes = segmentos.map((s) => Math.max(0, s.valor) / total);
  const inicios = fracoes.map((_, i) => fracoes.slice(0, i).reduce((t, f) => t + f, 0));
  return (
    <div
      className="donut"
      style={{ width: tamanho, height: tamanho }}
      role="img"
      aria-label={rotulo}
    >
      <svg
        width={tamanho}
        height={tamanho}
        viewBox={`0 0 ${tamanho} ${tamanho}`}
        style={{ transform: "rotate(-90deg)" }}
      >
        <circle
          cx={tamanho / 2}
          cy={tamanho / 2}
          r={r}
          fill="none"
          stroke="var(--heat-0)"
          strokeWidth={espessura}
        />
        {segmentos.map((s, i) => {
          const frac = fracoes[i] ?? 0;
          const inicio = inicios[i] ?? 0;
          return (
            <motion.circle
              key={s.rotulo}
              cx={tamanho / 2}
              cy={tamanho / 2}
              r={r}
              fill="none"
              stroke={s.cor}
              strokeWidth={espessura}
              strokeLinecap="butt"
              strokeDasharray={`${c} ${c}`}
              style={{ rotate: `${inicio * 360}deg`, transformOrigin: "50% 50%" }}
              initial={{ strokeDashoffset: c }}
              animate={{ strokeDashoffset: c * (1 - frac) }}
              transition={{ ...MOLA_SUAVE, delay: escalonar(i, 0.08, 0.1) }}
            />
          );
        })}
      </svg>
      {centro ? <div className="donut__centro">{centro}</div> : null}
    </div>
  );
}
