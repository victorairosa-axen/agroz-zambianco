// Classes da camada visual do Financeiro (redesign, ondas 3 e 4). Só aparência: nada aqui muda dado.
import { fmt } from "./comum";

/** Campo de texto e seleção (fundo afundado, foco em verde). */
export const CAMPO =
  "h-9 w-full min-w-0 rounded-lg border border-border bg-surface-sunk px-3 texto-pequeno text-ink outline-none transition-[border-color,box-shadow] focus:border-accent focus:ring-[3px] focus:ring-accent-soft disabled:opacity-60";
/** Rótulo em sobrelinha acima de um campo. */
export const ROTULO = "text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3";
/** Cabeçalho de coluna de tabela densa. */
export const TH =
  "whitespace-nowrap px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-[0.06em] text-ink-3";
/** Célula numérica (Space Grotesk tabular, alinhada à direita). */
export const NUM = "whitespace-nowrap text-right font-display tabular";
/** Linha de tabela com realce no hover. */
export const LINHA = "tab-linha border-t border-[var(--sup-linha)]";

/** "R$ 1.234,56" com espaço fino; números negativos com o sinal certo. */
export const brl = (v: number) => `R$ ${fmt(v)}`;

/** Escala quente (atenção → erro) para faixas de atraso; troca os tons do HeatStrip só dentro do bloco. */
export const ESCALA_ATRASO = {
  "--heat-1": "#f6e6c8",
  "--heat-2": "#e8bc7c",
  "--heat-3": "#c7803a",
  "--heat-4": "#b94040",
} as React.CSSProperties;
