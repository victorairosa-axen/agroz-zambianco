import { AnimatePresence, motion } from "motion/react";
import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from "lucide-react";
import { type ReactNode } from "react";
import { EXPO, MOLA_SUAVE, SAIDA } from "./movimento";

/**
 * Painel lateral que recolhe para um trilho estreito com mola (estilo Front/Intercom: fila à
 * esquerda, ficha à direita). O conteúdo aberto mantém a largura cheia durante a animação, para
 * não reflowar; o trilho recolhido mostra um resumo (`trilho`) ou só o botão de reabrir.
 * Onda 3 do redesign (atendimento); serve a qualquer tela com painéis laterais.
 */
type Props = {
  /** aria-label do <aside>. */
  rotulo: string;
  lado: "esquerda" | "direita";
  largura: number;
  larguraRecolhida?: number | undefined;
  recolhido: boolean;
  /** Sem `aoAlternar` o painel fica sempre aberto e sem botão. */
  aoAlternar?: (() => void) | undefined;
  /** Cabeçalho do painel aberto (o botão de recolher fica nele); sem título, o botão flutua no canto. */
  titulo?: string | undefined;
  /** Conteúdo do trilho quando recolhido (abaixo do botão de reabrir). */
  trilho?: ReactNode | undefined;
  className?: string | undefined;
  children: ReactNode;
};

export function PainelRecolhivel({
  rotulo,
  titulo,
  lado,
  largura,
  larguraRecolhida = 48,
  recolhido,
  aoAlternar,
  trilho,
  className = "",
  children,
}: Props) {
  const fechado = Boolean(aoAlternar) && recolhido;
  const IconeAbrir = lado === "esquerda" ? PanelLeftOpen : PanelRightOpen;
  const IconeFechar = lado === "esquerda" ? PanelLeftClose : PanelRightClose;
  const borda = lado === "esquerda" ? "border-r" : "border-l";
  const nome = rotulo.toLowerCase();
  const botaoRecolher = (posicao: string) => (
    <button
      type="button"
      onClick={aoAlternar}
      aria-label={`Recolher ${nome}`}
      aria-expanded
      title={`Recolher ${nome}`}
      className={`grid size-7 shrink-0 place-items-center rounded-md text-ink-3 transition-colors hover:bg-surface-sunk hover:text-ink ${posicao}`}
    >
      <IconeFechar size={15} aria-hidden />
    </button>
  );

  return (
    <motion.aside
      aria-label={rotulo}
      initial={false}
      animate={{ width: fechado ? larguraRecolhida : largura }}
      transition={MOLA_SUAVE}
      className={`relative flex shrink-0 flex-col overflow-hidden ${borda} border-border bg-surface ${className}`}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {fechado ? (
          <motion.div
            key="trilho"
            className="flex h-full flex-col items-center gap-2 py-2"
            style={{ width: larguraRecolhida }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: EXPO }}
            exit={{ opacity: 0, transition: SAIDA }}
          >
            <button
              type="button"
              onClick={aoAlternar}
              aria-label={`Mostrar ${nome}`}
              aria-expanded={false}
              title={`Mostrar ${nome}`}
              className="grid size-8 shrink-0 place-items-center rounded-md text-ink-3 transition-colors hover:bg-surface-sunk hover:text-ink"
            >
              <IconeAbrir size={16} aria-hidden />
            </button>
            {trilho ? <div className="min-h-0 w-full flex-1 overflow-y-auto">{trilho}</div> : null}
          </motion.div>
        ) : (
          <motion.div
            key="aberto"
            className="relative flex h-full min-h-0 flex-col"
            style={{ width: largura }}
            initial={{ opacity: 0, x: lado === "esquerda" ? -12 : 12 }}
            animate={{ opacity: 1, x: 0, transition: { ...MOLA_SUAVE, opacity: EXPO } }}
            exit={{ opacity: 0, transition: SAIDA }}
          >
            {titulo ? (
              <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-3">
                {aoAlternar ? botaoRecolher("") : null}
                <span className="truncate texto-mini font-semibold uppercase tracking-[0.06em] text-ink-3">
                  {titulo}
                </span>
              </div>
            ) : aoAlternar ? (
              botaoRecolher(`absolute top-2 z-10 ${lado === "esquerda" ? "right-2" : "left-2"}`)
            ) : null}
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.aside>
  );
}
