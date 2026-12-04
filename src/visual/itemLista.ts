import type { MotionProps } from "motion/react";
import { ENTRADA, MOLA } from "./movimento";

/**
 * Props de item para filhos diretos de `ListaAnimada`: `<motion.li {...ITEM_LISTA}>`.
 * O `ItemAnimado` de `Listas.tsx` é componente de função sem `forwardRef`; dentro do
 * `AnimatePresence mode="popLayout"` o React avisa "Function components cannot be given refs"
 * e a saída perde a medição. Um `motion.*` direto recebe o ref. Mesmo movimento do ItemAnimado.
 */
export const ITEM_LISTA = {
  layout: "position",
  variants: ENTRADA,
  initial: "oculto",
  animate: "visivel",
  exit: "saida",
  transition: { layout: MOLA },
} as const satisfies MotionProps;
