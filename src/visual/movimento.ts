import type { Transition, Variants } from "motion/react";

/**
 * Movimento do Hive (estilo bento): mola "a partir do repouso" com ~12% de sobressinal para o que
 * viaja (cartões, cursores, números), mola suave sem sobressinal para painéis grandes e expo só
 * para opacidade. Com "reduzir movimento" o MotionConfig do app corta as transformações.
 */
export const MOLA: Transition = { type: "spring", stiffness: 380, damping: 20, mass: 0.9 };
export const MOLA_SUAVE: Transition = { type: "spring", stiffness: 260, damping: 30, mass: 1 };
export const MOLA_RAPIDA: Transition = { type: "spring", stiffness: 560, damping: 32, mass: 0.7 };
export const EXPO: Transition = { duration: 0.42, ease: [0.16, 1, 0.3, 1] };
export const SAIDA: Transition = { duration: 0.18, ease: [0.4, 0, 1, 1] };

/** Atraso de entrada escalonada (por índice), em segundos. */
export const escalonar = (indice: number, passo = 0.045, base = 0.04) => base + indice * passo;

/** Entra subindo levemente; sai rápido. Usado em cartões, linhas e itens de lista. */
export const ENTRADA: Variants = {
  oculto: { opacity: 0, y: 8, scale: 0.985 },
  visivel: { opacity: 1, y: 0, scale: 1, transition: { ...MOLA, opacity: EXPO } },
  saida: { opacity: 0, y: -4, scale: 0.98, transition: SAIDA },
};

/** Pai que escalona os filhos que usam ENTRADA. */
export const ESCALONADO = (passo = 0.045): Variants => ({
  oculto: {},
  visivel: { transition: { staggerChildren: passo, delayChildren: 0.04 } },
});
