import { AnimatePresence, motion } from "motion/react";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import type { EstadoSalvar } from "./logica";
import { MOLA_RAPIDA } from "./movimento";

type Variante = "primary" | "secondary" | "ghost" | "danger";

const estilo: Record<Variante, string> = {
  primary:
    "bg-accent text-white hover:brightness-[.94] border border-transparent shadow-[0_1px_2px_rgba(26,23,19,.12),inset_0_1px_0_rgba(255,255,255,.22)]",
  secondary:
    "bg-surface text-ink-2 border border-border-strong hover:bg-surface-sunk hover:border-[rgba(26,23,19,.22)]",
  ghost: "bg-transparent text-ink-2 border border-transparent hover:bg-[rgba(26,23,19,.045)]",
  danger: "bg-error-soft text-error-strong border border-error hover:brightness-95",
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante | undefined;
  tamanho?: "sm" | "md" | undefined;
  /** Compatível com o uso antigo: equivale a `estado="salvando"`. */
  carregando?: boolean | undefined;
  /** Estados animados do salvar: ocioso, salvando (girando), salvo (check desenhado), erro. */
  estado?: EstadoSalvar | undefined;
};

function Giro() {
  return <span aria-hidden className="btn-giro" />;
}

function Check() {
  return (
    <svg aria-hidden width="14" height="14" viewBox="0 0 16 16" fill="none">
      <motion.path
        d="M3 8.5 6.5 12 13 4.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}

export const BotaoAcao = forwardRef<HTMLButtonElement, Props>(function BotaoAcao(
  {
    variante = "secondary",
    tamanho = "md",
    carregando,
    estado,
    disabled,
    className = "",
    children,
    type = "button",
    ...rest
  },
  ref,
) {
  const altura = tamanho === "sm" ? "h-7 px-2.5 texto-pequeno" : "h-8 px-3 texto-corpo";
  const atual: EstadoSalvar = carregando ? "salvando" : (estado ?? "ocioso");
  const ocupado = atual === "salvando";
  const animado = estado !== undefined || carregando;
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || ocupado}
      aria-busy={ocupado || undefined}
      data-estado={atual === "ocioso" ? undefined : atual}
      className={`btn inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${altura} ${estilo[variante]} ${className}`}
      {...rest}
    >
      {!animado ? (
        children
      ) : (
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={atual}
            className="inline-flex items-center gap-1.5"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={MOLA_RAPIDA}
          >
            {atual === "salvando" ? (
              <>
                <Giro />
                Aguarde…
              </>
            ) : atual === "salvo" ? (
              <>
                <Check />
                Salvo
              </>
            ) : atual === "erro" ? (
              <>Tentar de novo</>
            ) : (
              children
            )}
          </motion.span>
        </AnimatePresence>
      )}
    </button>
  );
});
