import { motion } from "motion/react";
import type { ReactNode } from "react";
import { MOLA, MOLA_SUAVE, escalonar } from "./movimento";

// Ranking em linhas com barra em trilho e marcadores (referência: BidOrc, tabela-ranking).
// Variante do `BarsH` da base visual com linha clicável, cor por item (ex.: faixas de atraso),
// texto de apoio e linha selecionada. Classes `barsh*`, `trilho*` e `medidor__marcador` da onda 1.

export type Marcador = { valor: number; rotulo: string; cor?: string };

export type ItemRanking = {
  id: string;
  rotulo: string;
  valor: number;
  /** Texto pequeno abaixo do rótulo (ex.: "12 leads · 3 ganhos"). */
  apoio?: ReactNode | undefined;
  /** Cor própria da barra (ex.: faixa de atraso); padrão: laranja da marca. */
  cor?: string | undefined;
  marcadores?: Marcador[] | undefined;
  /** Linha sem ação (ex.: "Sem origem" não filtra). */
  desabilitado?: boolean | undefined;
};

export function RankingBarras({
  itens,
  rotulo,
  formatar = (v) => v.toLocaleString("pt-BR"),
  maximo,
  aoClicar,
  selecionado,
  dicaClique,
}: {
  itens: readonly ItemRanking[];
  rotulo: string;
  formatar?: ((v: number) => string) | undefined;
  maximo?: number | undefined;
  /** Com ação, cada linha vira botão (teclado e leitor de tela). */
  aoClicar?: ((item: ItemRanking) => void) | undefined;
  selecionado?: string | null | undefined;
  /** Texto do botão para o leitor de tela, ex.: (i) => `Ver leads de ${i.rotulo}`. */
  dicaClique?: ((item: ItemRanking) => string) | undefined;
}) {
  const m =
    maximo ??
    Math.max(1, ...itens.flatMap((i) => [i.valor, ...(i.marcadores ?? []).map((k) => k.valor)]));
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / m) * 100))}%`;
  return (
    <ul className="barsh" aria-label={rotulo}>
      {itens.map((it, i) => {
        const sel = selecionado != null && selecionado === it.id;
        const apagado = selecionado != null && !sel;
        const corpo = (
          <>
            <span className="min-w-0">
              <span className="barsh__rotulo block" title={it.rotulo}>
                {it.rotulo}
              </span>
              {it.apoio ? (
                <span className="block truncate texto-micro leading-tight text-ink-3">
                  {it.apoio}
                </span>
              ) : null}
            </span>
            <span className="trilho relative" style={{ height: 10 }}>
              <motion.span
                className="trilho__barra block"
                style={{ background: it.cor ?? "var(--accent)" }}
                initial={{ width: 0 }}
                animate={{ width: pct(it.valor), opacity: apagado ? 0.35 : 1 }}
                transition={{ ...MOLA_SUAVE, delay: escalonar(i, 0.05, 0.05) }}
              />
              {(it.marcadores ?? []).map((k) => (
                <motion.span
                  key={k.rotulo}
                  className="medidor__marcador"
                  title={`${k.rotulo}: ${formatar(k.valor)}`}
                  style={{ background: k.cor ?? "var(--ink)" }}
                  initial={{ left: "0%", opacity: 0 }}
                  animate={{ left: `calc(${pct(k.valor)} - 1.5px)`, opacity: 1 }}
                  transition={{ ...MOLA, delay: escalonar(i, 0.05, 0.2) }}
                />
              ))}
            </span>
            <span className="barsh__valor tabular">{formatar(it.valor)}</span>
          </>
        );
        const marcadoresTexto = (it.marcadores ?? [])
          .map((k) => `${k.rotulo} ${formatar(k.valor)}`)
          .join(", ");
        return (
          <li key={it.id}>
            {aoClicar && !it.desabilitado ? (
              <button
                type="button"
                className="barsh__linha -mx-1.5 w-[calc(100%+12px)] rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-[rgba(26,23,19,.045)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                style={sel ? { background: "rgba(245,147,33,.10)" } : undefined}
                aria-pressed={selecionado !== undefined ? sel : undefined}
                aria-label={`${dicaClique ? dicaClique(it) : it.rotulo}: ${formatar(it.valor)}${marcadoresTexto ? ` (${marcadoresTexto})` : ""}`}
                onClick={() => aoClicar(it)}
              >
                {corpo}
              </button>
            ) : (
              <div className="barsh__linha py-1" title={marcadoresTexto || undefined}>
                {corpo}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
