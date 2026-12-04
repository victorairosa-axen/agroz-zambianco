import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { X } from "lucide-react";
import { useId, type ReactNode } from "react";
import { MOLA, MOLA_RAPIDA } from "./movimento";

export type Opcao<T extends string = string> = { id: T; rotulo: ReactNode };

/** Controle segmentado com cursor que desliza com mola até a opção ativa (padrão ObraOS + bento). */
export function BarraSelecao<T extends string>({
  opcoes,
  ativa,
  aoTrocar,
  rotulo,
  tamanho = "md",
}: {
  opcoes: readonly Opcao<T>[];
  ativa: T | null;
  aoTrocar: (id: T) => void;
  rotulo: string;
  tamanho?: "sm" | "md" | undefined;
}) {
  const grupo = useId();
  return (
    <LayoutGroup id={grupo}>
      <div className={`seg${tamanho === "sm" ? " seg--sm" : ""}`} role="group" aria-label={rotulo}>
        {opcoes.map((o) => {
          const sel = o.id === ativa;
          return (
            <button
              key={o.id}
              type="button"
              className="seg__item"
              aria-pressed={sel}
              onClick={() => aoTrocar(o.id)}
            >
              {sel ? (
                <motion.span
                  layoutId="cursor"
                  className="seg__cursor"
                  transition={MOLA}
                  aria-hidden
                />
              ) : null}
              <span className="relative">{o.rotulo}</span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}

/** Filtros ativos como pílulas removíveis: entram com mola, saem encolhendo e as vizinhas se reacomodam. */
export function Pilulas({
  itens,
  aoRemover,
  rotulo,
  aoLimpar,
}: {
  itens: readonly { id: string; rotulo: ReactNode }[];
  aoRemover: (id: string) => void;
  rotulo: string;
  aoLimpar?: (() => void) | undefined;
}) {
  return (
    <ul className="pilulas" aria-label={rotulo}>
      <AnimatePresence initial={false} mode="popLayout">
        {itens.map((i) => (
          <motion.li
            key={i.id}
            layout
            className="pilula"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={MOLA_RAPIDA}
          >
            <span>{i.rotulo}</span>
            <button
              type="button"
              className="pilula__x"
              aria-label={`Remover filtro ${typeof i.rotulo === "string" ? i.rotulo : ""}`.trim()}
              onClick={() => aoRemover(i.id)}
            >
              <X size={12} strokeWidth={2.4} />
            </button>
          </motion.li>
        ))}
        {aoLimpar && itens.length > 1 ? (
          <motion.li
            key="__limpar"
            layout
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button type="button" className="pilulas__limpar" onClick={aoLimpar}>
              Limpar filtros
            </button>
          </motion.li>
        ) : null}
      </AnimatePresence>
    </ul>
  );
}
