import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { EXPO, SAIDA } from "./movimento";

// Faixa de detalhe que abre logo abaixo de um gráfico, sem modal (referência: LotCom, mês selecionado).
// A altura anima de 0 até o conteúdo; ao trocar de item, o conteúdo troca com crossfade sem fechar a faixa.

export function FaixaDetalhe({
  aberta,
  chave,
  titulo,
  aoFechar,
  children,
}: {
  aberta: boolean;
  /** Muda quando outro item é escolhido (ex.: o mês), para o conteúdo trocar com crossfade. */
  chave: string;
  titulo: ReactNode;
  aoFechar: () => void;
  children: ReactNode;
}) {
  return (
    <AnimatePresence initial={false}>
      {aberta ? (
        <motion.div
          key="faixa"
          role="region"
          aria-label="Detalhe do item selecionado"
          aria-live="polite"
          className="overflow-hidden"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1, transition: EXPO }}
          exit={{ height: 0, opacity: 0, transition: SAIDA }}
        >
          <div className="mt-3 rounded-xl border border-[rgba(245,147,33,.28)] bg-[rgba(245,147,33,.06)] px-3.5 py-3">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={chave}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0, transition: EXPO }}
                exit={{ opacity: 0, y: -4, transition: SAIDA }}
              >
                <div className="mb-2 flex items-center gap-2">
                  <span className="font-display texto-corpo font-bold text-ink">{titulo}</span>
                  <button
                    type="button"
                    onClick={aoFechar}
                    aria-label="Fechar detalhe"
                    className="ml-auto inline-grid size-6 place-items-center rounded-full text-ink-3 hover:bg-[rgba(26,23,19,.06)] hover:text-ink"
                  >
                    <X size={14} aria-hidden />
                  </button>
                </div>
                {children}
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/** Linha de números da faixa: rótulo pequeno em cima, valor tabular embaixo. */
export function NumerosDetalhe({
  itens,
}: {
  itens: readonly { rotulo: string; valor: ReactNode; tom?: "ok" | "warn" | "error" }[];
}) {
  const cor = { ok: "text-ok", warn: "text-warn", error: "text-error" } as const;
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(118px,1fr))] gap-x-4 gap-y-2">
      {itens.map((i) => (
        <div key={i.rotulo} className="min-w-0">
          <dt className="texto-micro font-semibold uppercase tracking-[.06em] text-ink-3">
            {i.rotulo}
          </dt>
          <dd
            className={`font-display texto-grande font-semibold tabular ${i.tom ? cor[i.tom] : "text-ink"}`}
          >
            {i.valor}
          </dd>
        </div>
      ))}
    </dl>
  );
}
