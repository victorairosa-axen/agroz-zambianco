import { Link } from "@tanstack/react-router";
import useSWR from "swr";
import { motion } from "motion/react";
import { apiFetch } from "@/lib/api";
import { useAppStore, useEffectiveFazendaId } from "@/lib/store";
import { Maquina } from "@/types";
import { formatCurrency } from "@/lib/utils";
import { Tractor, TrendingDown, Gauge, Pencil } from "lucide-react";
import { BarraProgresso, Esqueleto, ITEM_LISTA, ListaAnimada, Selo } from "@/visual";

import { MaquinaFormDialog } from "./MaquinaFormDialog";
import { useState } from "react";

/** Listas longas: só os primeiros cartões animam a entrada; o resto aparece direto. */
const ANIMA_ATE = 30;

export function MaquinasGrid() {
  const { activeFazendaId } = useAppStore();
  const effectiveFazendaId = useEffectiveFazendaId();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingMaquina, setEditingMaquina] = useState<Maquina | null>(null);

  const { data, isLoading, mutate } = useSWR<Maquina[]>(
    effectiveFazendaId
      ? `/patrimonio/maquinas?fazenda_id=${effectiveFazendaId}`
      : `/patrimonio/maquinas`,
    apiFetch,
  );

  const handleEdit = (e: React.MouseEvent, m: Maquina) => {
    e.preventDefault();
    e.stopPropagation();
    setEditingMaquina(m);
    setIsFormOpen(true);
  };

  if (!activeFazendaId) {
    return (
      <div className="sup sup--estatico vazio">
        <span className="vazio__icone" aria-hidden>
          <Tractor className="w-5 h-5" />
        </span>
        <p className="texto-pequeno text-ink-3">Selecione uma fazenda</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
        aria-busy="true"
        aria-label="Carregando máquinas"
      >
        {[...Array(6)].map((_, i) => (
          <Esqueleto key={i} altura={196} raio={16} />
        ))}
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="vazio rounded-2xl border border-dashed border-border-strong h-64 justify-center">
        <span className="vazio__icone" aria-hidden>
          <Tractor className="w-5 h-5" />
        </span>
        <p className="texto-corpo font-semibold text-ink-2">Nenhuma máquina cadastrada.</p>
        <p className="texto-mini text-ink-3">
          Use o botão &quot;Nova Máquina&quot; acima para adicionar.
        </p>
      </div>
    );
  }

  return (
    <>
      <ListaAnimada
        como="ul"
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
        rotulo="Máquinas e equipamentos"
      >
        {data.map((maquina, i) => {
          const valueLost = maquina.valor_inicial - maquina.valor_atual;
          const depPerc = maquina.valor_inicial > 0 ? (valueLost / maquina.valor_inicial) * 100 : 0;

          const cartao = (
            <Link
              to="/patrimonio/maquinas/$id"
              params={{ id: maquina.id }}
              className="sup sup--estatico sup--interativo group h-full overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <span
                    className="sup__icone bg-accent-soft text-accent-ink"
                    style={{ width: 36, height: 36, borderRadius: 12 }}
                    aria-hidden
                  >
                    <Tractor className="w-[18px] h-[18px]" />
                  </span>
                  <div className="flex items-center gap-1">
                    <Selo tom="neutro">{maquina.tipo}</Selo>
                    <button
                      type="button"
                      className="inline-grid h-7 w-7 place-items-center rounded-lg text-ink-3 opacity-0 transition-opacity hover:bg-[rgba(26,23,19,.06)] hover:text-ink group-hover:opacity-100 focus-visible:opacity-100"
                      onClick={(e) => handleEdit(e, maquina)}
                      aria-label={`Editar ${maquina.nome}`}
                      title="Editar"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <h3 className="mt-3 font-display texto-grande font-bold text-ink truncate group-hover:text-accent-ink transition-colors">
                  {maquina.nome}
                </h3>

                <p className="mt-3 texto-micro font-bold uppercase tracking-[.08em] text-ink-3">
                  Valor atual
                </p>
                <p className="font-display text-[22px] leading-tight font-bold tabular text-ink">
                  {formatCurrency(maquina.valor_atual)}
                </p>

                <div className="mt-3 flex items-center justify-between texto-pequeno">
                  <span className="inline-flex items-center gap-1.5 text-ink-3">
                    <Gauge className="w-4 h-4" aria-hidden />
                    <span className="tabular">{maquina.km_atual.toLocaleString("pt-BR")} km</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface-sunk px-2 py-0.5 texto-mini font-semibold text-ink-2 tabular">
                    <TrendingDown className="w-3 h-3" aria-hidden />-{depPerc.toFixed(1)}%
                  </span>
                </div>
              </div>

              <div className="px-4 pb-3">
                <BarraProgresso
                  valor={Math.min(depPerc, 100)}
                  tom={depPerc >= 50 ? "warn" : "neutro"}
                  altura={6}
                  rotulo={`Depreciação de ${maquina.nome}`}
                />
              </div>

              <div className="border-t border-[var(--sup-linha)] bg-[rgba(26,23,19,.02)] px-4 py-2.5 texto-mini text-ink-3">
                Inicial: <span className="tabular">{formatCurrency(maquina.valor_inicial)}</span>
              </div>
            </Link>
          );

          return i < ANIMA_ATE ? (
            <motion.li key={maquina.id} {...ITEM_LISTA} className="min-w-0">
              {cartao}
            </motion.li>
          ) : (
            <li key={maquina.id} className="min-w-0">
              {cartao}
            </li>
          );
        })}
      </ListaAnimada>

      {/* Dialog de edição — nova máquina é controlada pela página pai */}
      <MaquinaFormDialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        maquina={editingMaquina}
        fazendaId={activeFazendaId}
        onSuccess={() => {
          mutate();
          setIsFormOpen(false);
        }}
      />
    </>
  );
}
