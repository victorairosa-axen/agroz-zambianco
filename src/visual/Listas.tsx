import { AnimatePresence, LayoutGroup, motion, type HTMLMotionProps } from "motion/react";
import { Children, forwardRef, isValidElement, useId, type ReactNode, type Ref } from "react";
import { ENTRADA, ESCALONADO, MOLA } from "./movimento";

/**
 * Lista que se reacomoda com mola (FLIP do bento): itens novos entram, removidos saem e os vizinhos
 * deslizam para o lugar. Use com `ItemAnimado` (cada filho precisa de `key` estável).
 */
export function ListaAnimada({
  children,
  className = "",
  como = "div",
  rotulo,
}: {
  children: ReactNode;
  className?: string | undefined;
  como?: "div" | "ul" | "ol" | undefined;
  rotulo?: string | undefined;
}) {
  const grupo = useId();
  const Como = como;
  return (
    <LayoutGroup id={grupo}>
      <Como className={className} aria-label={rotulo}>
        <AnimatePresence initial={false} mode="popLayout">
          {children}
        </AnimatePresence>
      </Como>
    </LayoutGroup>
  );
}

type ItemProps = Omit<HTMLMotionProps<"div">, "ref"> & { como?: "div" | "li" };

/** Item de `ListaAnimada`: layout com mola, entrada e saída suaves. */
// Precisa aceitar ref: o AnimatePresence em modo popLayout mede o item pela ref na saída.
export const ItemAnimado = forwardRef<HTMLElement, ItemProps>(function ItemAnimado(
  { como = "div", children, ...rest },
  ref,
) {
  const props = {
    layout: "position" as const,
    variants: ENTRADA,
    initial: "oculto",
    animate: "visivel",
    exit: "saida",
    transition: { layout: MOLA },
    ...rest,
  };
  if (como === "li")
    return (
      <motion.li ref={ref as Ref<HTMLLIElement>} {...(props as HTMLMotionProps<"li">)}>
        {children as ReactNode}
      </motion.li>
    );
  return (
    <motion.div ref={ref as Ref<HTMLDivElement>} {...props}>
      {children as ReactNode}
    </motion.div>
  );
});

/** Entrada escalonada dos filhos na montagem (grade de cartões, blocos de uma tela). */
export function EntradaEscalonada({
  children,
  className = "",
  passo = 0.045,
}: {
  children: ReactNode;
  className?: string | undefined;
  passo?: number | undefined;
}) {
  return (
    <motion.div
      className={className}
      variants={ESCALONADO(passo)}
      initial="oculto"
      animate="visivel"
    >
      {Children.map(children, (filho, i) =>
        isValidElement(filho) ? (
          <motion.div key={filho.key ?? i} variants={ENTRADA} className="min-w-0">
            {filho}
          </motion.div>
        ) : (
          filho
        ),
      )}
    </motion.div>
  );
}
