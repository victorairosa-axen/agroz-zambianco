import { create } from "zustand";

/** Valor especial que representa "todas as fazendas" no seletor da TopBar. */
export const ALL_FAZENDAS = "all";

/** Retorna se o id representa a seleção de "todas as fazendas". */
export const isAllFazendas = (id: string | null) => id === ALL_FAZENDAS;

/**
 * Retorna o fazenda_id efetivo para filtrar queries:
 * - null quando "Todas as Fazendas" (ALL_FAZENDAS) estiver selecionado → sem filtro por fazenda
 * - null quando nenhuma fazenda está selecionada
 * - string UUID quando uma fazenda específica estiver selecionada
 */
export const useEffectiveFazendaId = () => {
  const id = useAppStore((s) => s.activeFazendaId);
  return id && !isAllFazendas(id) ? id : null;
};

interface AppState {
  activeFazendaId: string | null;
  setActiveFazendaId: (id: string | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeFazendaId: null,
  setActiveFazendaId: (id) => set({ activeFazendaId: id }),
}));
