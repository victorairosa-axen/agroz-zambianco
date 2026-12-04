import { useEffect, useId, useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDownLeft, ArrowUpRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BarraSelecao, BotaoSalvar, EXPO, MOLA_SUAVE, SAIDA } from "@/visual";
import { CAMPO, ROTULO } from "./estilos";
import type { Financeiro } from "./useFinanceiro";

/**
 * Painel lateral "Novo lançamento" (onda 4 do redesign): entra da direita com mola, fecha no Esc,
 * no véu ou no ×. Salvar usa o mesmo salvarNovo do useFinanceiro, com os estados do BotaoSalvar.
 */
export function NovoLancamento({ fin }: { fin: Financeiro }) {
  const { D, novo, novoAberto, salvarNovo, setNovo, setNovoAberto } = fin;
  const idTitulo = useId();
  const primeiro = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!novoAberto) return;
    const fechar = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNovoAberto(false);
    };
    window.addEventListener("keydown", fechar);
    const t = setTimeout(() => primeiro.current?.focus(), 120);
    return () => {
      window.removeEventListener("keydown", fechar);
      clearTimeout(t);
    };
  }, [novoAberto, setNovoAberto]);

  const campo = (rotulo: string, controle: ReactNode) => (
    <label className="flex flex-col gap-1.5">
      <span className={ROTULO}>{rotulo}</span>
      {controle}
    </label>
  );

  return (
    <AnimatePresence>
      {novoAberto && (
        <motion.div
          key="veu"
          className="fixed inset-0 z-[60] flex justify-end bg-[rgba(28,25,23,.42)] backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: EXPO }}
          exit={{ opacity: 0, transition: SAIDA }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setNovoAberto(false);
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={idTitulo}
            className="flex h-full w-[440px] max-w-full flex-col bg-ground shadow-[-12px_0_40px_rgba(28,25,23,.22)]"
            initial={{ x: "100%" }}
            animate={{ x: 0, transition: MOLA_SUAVE }}
            exit={{ x: "100%", transition: SAIDA }}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--sup-linha)] bg-surface px-5 py-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-4">
                  Financeiro
                </p>
                <h2 id={idTitulo} className="font-display text-[18px] font-bold text-ink">
                  Novo lançamento
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setNovoAberto(false)}
                aria-label="Fechar"
                className="inline-grid size-8 place-items-center rounded-lg border border-border bg-surface text-ink-2 transition hover:bg-surface-sunk hover:text-ink"
              >
                <X size={16} aria-hidden />
              </button>
            </div>

            <form
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={(e) => e.preventDefault()}
              noValidate
            >
              <div className="flex flex-col gap-4 overflow-y-auto px-5 py-5">
                <BarraSelecao
                  rotulo="Tipo do lançamento"
                  ativa={novo.tipo === "entrada" ? "entrada" : "saida"}
                  aoTrocar={(t) => setNovo({ ...novo, tipo: t })}
                  opcoes={[
                    {
                      id: "saida",
                      rotulo: (
                        <span className="inline-flex items-center gap-1.5">
                          <ArrowUpRight size={14} className="text-error" aria-hidden /> Saída
                        </span>
                      ),
                    },
                    {
                      id: "entrada",
                      rotulo: (
                        <span className="inline-flex items-center gap-1.5">
                          <ArrowDownLeft size={14} className="text-ok" aria-hidden /> Entrada
                        </span>
                      ),
                    },
                  ]}
                />
                {campo(
                  "Fornecedor / favorecido",
                  <input
                    ref={primeiro}
                    value={novo.forn}
                    onChange={(e) => setNovo({ ...novo, forn: e.target.value })}
                    placeholder="Ex.: CAPAL COOPERATIVA"
                    className={`${CAMPO} h-10 bg-surface`}
                  />,
                )}
                {campo(
                  "Valor (R$)",
                  <input
                    value={novo.valor}
                    onChange={(e) => setNovo({ ...novo, valor: e.target.value })}
                    placeholder="0,00"
                    inputMode="decimal"
                    className={`${CAMPO} h-10 bg-surface font-display tabular`}
                  />,
                )}
                {campo(
                  "Data",
                  <input
                    type="date"
                    value={novo.data}
                    onChange={(e) => setNovo({ ...novo, data: e.target.value })}
                    className={`${CAMPO} h-10 bg-surface`}
                  />,
                )}
                {campo(
                  "Categoria",
                  <select
                    value={novo.cat}
                    onChange={(e) => setNovo({ ...novo, cat: e.target.value })}
                    className={`${CAMPO} h-10 cursor-pointer bg-surface`}
                  >
                    <option value="">— selecione —</option>
                    {D.categorias.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>,
                )}
                {campo(
                  "Observação",
                  <input
                    value={novo.obs}
                    onChange={(e) => setNovo({ ...novo, obs: e.target.value })}
                    placeholder="Ex.: FOLHA DE PAGAMENTO"
                    className={`${CAMPO} h-10 bg-surface`}
                  />,
                )}
              </div>

              <div className="mt-auto flex gap-2.5 border-t border-[var(--sup-linha)] bg-surface px-5 py-4">
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 flex-1"
                  onClick={() => setNovoAberto(false)}
                >
                  Cancelar
                </Button>
                <BotaoSalvar
                  type="submit"
                  className="h-10! flex-[1.4] texto-corpo"
                  aoSalvar={async () => {
                    if (!(await salvarNovo())) throw new Error("não salvou");
                  }}
                >
                  Salvar lançamento
                </BotaoSalvar>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
