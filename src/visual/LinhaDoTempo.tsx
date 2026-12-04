import { motion } from "motion/react";
import { Check, X } from "lucide-react";
import type { ReactNode } from "react";
import type { EstadoEtapa } from "./Assistente";
import { Selo, type Tom } from "./graficos";
import { ENTRADA, ESCALONADO, MOLA } from "./movimento";

export type MarcoLinhaDoTempo = {
  id: string;
  titulo: string;
  estado: EstadoEtapa;
  selo?: { texto: string; tom: Tom } | undefined;
  conteudo: ReactNode;
};

const NO: Record<EstadoEtapa, string> = {
  feito: "bg-ok text-white border-ok",
  atual: "bg-accent text-white border-accent shadow-[0_0_0_4px_var(--accent-soft)]",
  pendente: "bg-surface text-ink-3 border-border-strong",
  erro: "bg-error-soft text-error-strong border-error",
};

/**
 * Linha do tempo vertical em marcos (referência Appian timeline): nó numerado com estado,
 * trilho que se pinta até o último marco feito, título com Selo e o conteúdo do marco logo abaixo.
 * Os marcos entram escalonados; em tela estreita tudo empilha na mesma coluna.
 */
export function LinhaDoTempo({ marcos, rotulo }: { marcos: MarcoLinhaDoTempo[]; rotulo: string }) {
  return (
    <motion.ol
      aria-label={rotulo}
      className="flex flex-col"
      variants={ESCALONADO(0.07)}
      initial="oculto"
      animate="visivel"
    >
      {marcos.map((m, i) => {
        const ultimo = i === marcos.length - 1;
        return (
          <motion.li
            key={m.id}
            variants={ENTRADA}
            className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-x-3"
          >
            <div className="relative flex flex-col items-center">
              <motion.span
                className={`z-[1] grid h-7 w-7 shrink-0 place-items-center rounded-full border font-display texto-pequeno font-bold ${NO[m.estado]}`}
                initial={{ scale: 0.4 }}
                animate={{ scale: 1 }}
                transition={{ ...MOLA, delay: 0.08 + i * 0.07 }}
                aria-hidden
              >
                {m.estado === "feito" ? (
                  <Check size={14} strokeWidth={3} />
                ) : m.estado === "erro" ? (
                  <X size={14} strokeWidth={3} />
                ) : (
                  i + 1
                )}
              </motion.span>
              {!ultimo ? (
                <span
                  className="relative my-1 w-[2px] flex-1 overflow-hidden rounded-full bg-border"
                  aria-hidden
                >
                  {m.estado === "feito" ? (
                    <motion.span
                      className="absolute inset-x-0 top-0 block bg-ok"
                      initial={{ height: 0 }}
                      animate={{ height: "100%" }}
                      transition={{
                        duration: 0.5,
                        ease: [0.16, 1, 0.3, 1],
                        delay: 0.15 + i * 0.07,
                      }}
                    />
                  ) : null}
                </span>
              ) : null}
            </div>
            <div className={`min-w-0 ${ultimo ? "" : "pb-6"}`}>
              <div className="mb-3 flex min-h-7 flex-wrap items-center gap-2">
                <span className="texto-mini font-bold uppercase tracking-[.06em] text-ink-3">
                  {m.titulo}
                </span>
                {m.selo ? <Selo tom={m.selo.tom}>{m.selo.texto}</Selo> : null}
              </div>
              {m.conteudo}
            </div>
          </motion.li>
        );
      })}
    </motion.ol>
  );
}
