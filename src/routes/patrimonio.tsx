import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { abaDaBusca, abaValida } from "@/components/layout/abaNaUrl";
import { FarmMapLazy } from "@/components/maps/FarmMapLazy";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Users,
  Plus,
  Edit2,
  Trash2,
  MapPin,
  Layers,
  Wrench,
  Fuel,
  Gauge,
  ShoppingCart,
  BarChart3,
  Ruler,
  Grid3x3,
  Maximize2,
  SquareDashed,
  ShieldCheck,
} from "lucide-react";
import { motion } from "motion/react";
import { RegistrosFrota } from "@/components/frota/RegistrosFrota";
import { HorimetroPainel } from "@/components/frota/HorimetroPainel";
import { CustosFrota } from "@/components/frota/CustosFrota";
import { useAppStore, isAllFazendas } from "@/lib/store";
import { MaquinasGrid } from "@/components/patrimonio/MaquinasGrid";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FazendaFormSheet } from "@/components/patrimonio/FazendaFormSheet";
import { TalhaoFormDialog } from "@/components/patrimonio/TalhaoFormDialog";
import { corDoTalhao } from "@/components/patrimonio/coresTalhao";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { MaquinaFormDialog } from "@/components/patrimonio/MaquinaFormDialog";
import useSWR, { useSWRConfig } from "swr";
import { apiFetch } from "@/lib/api";
import type { Fazenda, Talhao } from "@/types";
import { formatHectares } from "@/lib/utils";
import { Esqueleto, ITEM_LISTA, KpiCartao, ListaAnimada } from "@/visual";

export const Route = createFileRoute("/patrimonio")({
  validateSearch: abaDaBusca,
  component: PatrimonioPage,
});

const ABAS = [
  "propriedades",
  "maquinas",
  "manutencao",
  "abastecimentos",
  "horimetro",
  "compras",
  "documentos",
  "custos",
] as const;

/** Listas longas: só os primeiros itens animam a entrada; o resto aparece direto. */
const ANIMA_ATE = 30;

function PatrimonioPage() {
  const { activeFazendaId, setActiveFazendaId } = useAppStore();
  const navigate = useNavigate({ from: Route.fullPath });
  const aba = abaValida(Route.useSearch().aba, ABAS, "propriedades");

  // CRUD States
  const [isFazendaSheetOpen, setIsFazendaSheetOpen] = useState(false);
  const [isTalhaoDialogOpen, setIsTalhaoDialogOpen] = useState(false);
  const [isMaquinaFormOpen, setIsMaquinaFormOpen] = useState(false);
  const [editingFazenda, setEditingFazenda] = useState<Fazenda | null>(null);
  const [editingTalhao, setEditingTalhao] = useState<Talhao | null>(null);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{
    id: string;
    type: "fazenda" | "talhao";
  } | null>(null);

  const { mutate } = useSWRConfig();

  // Data Fetching
  const { data: fazendas, mutate: mutateFazendas } = useSWR<Fazenda[]>("/fazendas", apiFetch);
  const {
    data: talhoes,
    isLoading: loadingTalhoes,
    mutate: mutateTalhoes,
  } = useSWR<Talhao[]>(activeFazendaId ? `/talhoes?fazenda_id=${activeFazendaId}` : null, apiFetch);

  const selectedFazenda = fazendas?.find((f) => f.id === activeFazendaId);

  // Números da grade de talhões (só leitura do que já veio da API).
  const areaTalhoes = (talhoes ?? []).reduce((s, t) => s + Number(t.area_hectares || 0), 0);
  const maiorTalhao = Math.max(0, ...(talhoes ?? []).map((t) => Number(t.area_hectares || 0)));
  const areaTotal = Number(selectedFazenda?.area_total_hectares || 0);

  const handleNewFazenda = () => {
    setEditingFazenda(null);
    setIsFazendaSheetOpen(true);
  };

  const handleEditFazenda = (f: Fazenda) => {
    setEditingFazenda(f);
    setIsFazendaSheetOpen(true);
  };

  const handleNewTalhao = () => {
    setEditingTalhao(null);
    setIsTalhaoDialogOpen(true);
  };

  const handleEditTalhao = (t: Talhao) => {
    setEditingTalhao(t);
    setIsTalhaoDialogOpen(true);
  };

  const confirmDelete = (id: string, type: "fazenda" | "talhao") => {
    setItemToDelete({ id, type });
    setIsDeleteConfirmOpen(true);
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;

    try {
      const endpoint =
        itemToDelete.type === "fazenda"
          ? `/fazendas/${itemToDelete.id}`
          : `/talhoes/${itemToDelete.id}`;
      await apiFetch(endpoint, { method: "DELETE" });

      if (itemToDelete.type === "fazenda") {
        mutateFazendas();
        if (activeFazendaId === itemToDelete.id) setActiveFazendaId("");
      } else {
        mutateTalhoes();
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro desconhecido";
      const userFriendlyMessage =
        message.toLowerCase().includes("foreign key") ||
        message.toLowerCase().includes("violação de chave")
          ? "Não é possível excluir este item pois existem registros vinculados a ele (talhões ou máquinas)."
          : message;

      alert(
        `Falha ao excluir ${itemToDelete.type === "fazenda" ? "fazenda" : "talhão"}: ${userFriendlyMessage}`,
      );
      console.error(err);
    } finally {
      setIsDeleteConfirmOpen(false);
      setItemToDelete(null);
    }
  };

  return (
    <div className="space-y-5 pb-12 flex flex-col h-[calc(100vh-theme('spacing.16')-48px)]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display texto-subtitulo font-bold tracking-tight text-ink">
            Gestão de Patrimônio
          </h2>
          <p className="texto-pequeno text-ink-3">Fazendas, talhões, máquinas e custos da frota</p>
        </div>
      </div>

      <Tabs
        value={aba}
        onValueChange={(v) => void navigate({ search: { aba: v }, replace: true })}
        className="flex-1 flex flex-col min-h-0"
      >
        <TabsList className="h-auto mb-4 shrink-0 flex justify-start w-full max-w-full overflow-x-auto sm:w-fit max-lg:hidden">
          {[
            { v: "propriedades", rot: "Fazendas e talhões", Icon: Layers },
            { v: "maquinas", rot: "Máquinas", Icon: Users },
            { v: "manutencao", rot: "Manutenção", Icon: Wrench },
            { v: "abastecimentos", rot: "Abastecimentos", Icon: Fuel },
            { v: "horimetro", rot: "Horímetro", Icon: Gauge },
            { v: "compras", rot: "Compras", Icon: ShoppingCart },
            { v: "documentos", rot: "IPVA e seguro", Icon: ShieldCheck },
            { v: "custos", rot: "Custos", Icon: BarChart3 },
          ].map(({ v, rot, Icon }) => (
            <TabsTrigger key={v} value={v} className="h-9 shrink-0 px-3.5 texto-pequeno">
              <Icon className="w-4 h-4" aria-hidden /> {rot}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent
          value="propriedades"
          className="flex-1 min-h-0 mt-0 outline-none flex flex-col lg:flex-row gap-4 lg:gap-5 overflow-auto lg:overflow-hidden"
        >
          {/* Mapa: contêiner sem transform (o Leaflet calcula as posições por ele) */}
          <div className="min-h-[280px] flex-1 rounded-2xl border border-[var(--sup-borda)] overflow-hidden relative bg-surface-sunk shadow-[0_10px_28px_-14px_rgba(28,25,23,.16)]">
            <FarmMapLazy activeFazendaId={activeFazendaId} />
          </div>

          {/* Painel lateral */}
          <Card
            className={`w-full lg:w-96 shrink-0 flex flex-col transition-opacity duration-300 ${activeFazendaId ? "opacity-100" : "opacity-0 pointer-events-none"}`}
          >
            {selectedFazenda ? (
              <>
                <div className="sup__cabecalho border-b border-[var(--sup-linha)] pb-3">
                  <span className="sup__icone bg-accent-soft text-accent-ink" aria-hidden>
                    <MapPin className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-display texto-grande font-bold text-ink truncate">
                      {selectedFazenda.nome}
                    </p>
                    <p className="texto-mini text-ink-3 truncate">{selectedFazenda.localizacao}</p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-ink-3"
                      onClick={() => handleEditFazenda(selectedFazenda)}
                      aria-label="Editar fazenda"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-error"
                      onClick={() => confirmDelete(selectedFazenda.id, "fazenda")}
                      aria-label="Remover fazenda"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="flex-1 flex flex-col min-h-0 p-4 gap-4">
                  <div className="grid grid-cols-2 gap-3">
                    <KpiCartao
                      rotulo="Área total"
                      valor={areaTotal}
                      formato="decimal"
                      icone={Ruler}
                      apoio="hectares"
                      indice={0}
                    />
                    <KpiCartao
                      rotulo="Em talhões"
                      valor={formatHectares(areaTalhoes)}
                      icone={Grid3x3}
                      apoio={`${(talhoes ?? []).length} talhão(ões)${areaTotal > 0 ? ` · ${Math.round((areaTalhoes / areaTotal) * 100)}%` : ""}`}
                      carregando={loadingTalhoes}
                      indice={1}
                    />
                    {/* 2 blocos extras só no celular: contas sobre os mesmos talhões já carregados */}
                    <div className="contents lg:hidden">
                      <KpiCartao
                        rotulo="Maior talhão"
                        valor={formatHectares(maiorTalhao)}
                        icone={Maximize2}
                        apoio="área do maior talhão"
                        carregando={loadingTalhoes}
                        indice={2}
                      />
                      <KpiCartao
                        rotulo="Fora de talhões"
                        valor={formatHectares(Math.max(0, areaTotal - areaTalhoes))}
                        icone={SquareDashed}
                        apoio="área total menos talhões"
                        carregando={loadingTalhoes}
                        indice={3}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <h4 className="texto-micro font-bold uppercase tracking-[.08em] text-ink-3">
                      Talhões
                    </h4>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleNewTalhao}
                      className="h-7 gap-1 texto-mini"
                    >
                      <Plus className="w-3.5 h-3.5" /> Adicionar
                    </Button>
                  </div>

                  <div className="flex-1 overflow-y-auto pr-1 custom-scrollbar">
                    {loadingTalhoes ? (
                      <div className="grid grid-cols-2 gap-2">
                        {[...Array(4)].map((_, i) => (
                          <Esqueleto key={i} altura={76} raio={12} />
                        ))}
                      </div>
                    ) : talhoes && talhoes.length > 0 ? (
                      <ListaAnimada
                        como="ul"
                        className="grid grid-cols-2 gap-2"
                        rotulo="Talhões da fazenda"
                      >
                        {talhoes.map((t, i) => {
                          const area = Number(t.area_hectares || 0);
                          const cor = corDoTalhao(area, maiorTalhao);
                          const corpo = (
                            <div
                              className="group relative h-full rounded-xl border p-3 transition-shadow hover:shadow-[0_6px_16px_-8px_rgba(28,25,23,.3)]"
                              style={{
                                background: cor.fundo,
                                color: cor.texto,
                                borderColor: cor.borda,
                              }}
                            >
                              <p className="texto-pequeno font-bold truncate pr-12" title={t.nome}>
                                {t.nome}
                              </p>
                              <p className="font-display texto-grande font-semibold tabular mt-1">
                                {formatHectares(t.area_hectares)}
                              </p>
                              {areaTalhoes > 0 ? (
                                <p className="texto-micro opacity-80">
                                  {Math.round((area / areaTalhoes) * 100)}% da área em talhões
                                </p>
                              ) : null}
                              <div className="absolute right-1.5 top-1.5 flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                                <button
                                  type="button"
                                  className="inline-grid h-6 w-6 place-items-center rounded-md bg-white/85 text-ink-2 hover:bg-white"
                                  onClick={() => handleEditTalhao(t)}
                                  aria-label={`Editar talhão ${t.nome}`}
                                >
                                  <Edit2 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  className="inline-grid h-6 w-6 place-items-center rounded-md bg-white/85 text-error hover:bg-white"
                                  onClick={() => confirmDelete(t.id, "talhao")}
                                  aria-label={`Remover talhão ${t.nome}`}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                          return i < ANIMA_ATE ? (
                            <motion.li key={t.id} {...ITEM_LISTA}>
                              {corpo}
                            </motion.li>
                          ) : (
                            <li key={t.id}>{corpo}</li>
                          );
                        })}
                      </ListaAnimada>
                    ) : (
                      <div className="vazio">
                        <span className="vazio__icone" aria-hidden>
                          <Grid3x3 className="w-5 h-5" />
                        </span>
                        <p className="texto-pequeno font-semibold text-ink-2">
                          Nenhum talhão cadastrado.
                        </p>
                        <p className="texto-mini text-ink-3">
                          Use &quot;Adicionar&quot; para criar o primeiro.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="vazio flex-1 justify-center">
                <span className="vazio__icone" aria-hidden>
                  <MapPin className="w-5 h-5" />
                </span>
                <p className="texto-pequeno text-ink-3">
                  Selecione uma fazenda no mapa ou no filtro para gerenciar talhões.
                </p>
              </div>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="maquinas" className="flex-1 min-h-0 mt-0 outline-none overflow-y-auto">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display texto-grande font-bold text-ink">
                  Máquinas e Equipamentos
                </h3>
                <p className="texto-mini text-ink-3">Valor atual, uso e depreciação de cada uma</p>
              </div>
              <Button
                size="sm"
                onClick={() => setIsMaquinaFormOpen(true)}
                disabled={!activeFazendaId || isAllFazendas(activeFazendaId)}
                title={
                  isAllFazendas(activeFazendaId)
                    ? "Selecione uma fazenda específica para adicionar máquinas"
                    : undefined
                }
                className="gap-2 h-9"
              >
                <Plus className="w-4 h-4" /> Nova Máquina
              </Button>
            </div>
            <MaquinasGrid />
          </div>
        </TabsContent>
        <TabsContent
          value="abastecimentos"
          className="flex-1 min-h-0 mt-0 outline-none overflow-y-auto space-y-8"
        >
          <RegistrosFrota
            recurso="abastecimentos"
            escopo="veiculos"
            titulo="Abastecimento de veículos"
          />
          <RegistrosFrota
            recurso="abastecimentos"
            escopo="nao_veiculos"
            titulo="Combustível por máquina"
          />
        </TabsContent>
        <TabsContent
          value="manutencao"
          className="flex-1 min-h-0 mt-0 outline-none overflow-y-auto"
        >
          <RegistrosFrota recurso="manutencoes" titulo="Histórico de manutenção" />
        </TabsContent>
        <TabsContent value="horimetro" className="flex-1 min-h-0 mt-0 outline-none overflow-y-auto">
          <HorimetroPainel />
        </TabsContent>
        <TabsContent
          value="compras"
          className="flex-1 min-h-0 mt-0 outline-none overflow-y-auto space-y-8"
        >
          <RegistrosFrota recurso="compras-combustivel" titulo="Compras de diesel e combustível" />
          <RegistrosFrota
            recurso="compras-insumos"
            titulo="Compras de óleos, lubrificantes e insumos"
          />
        </TabsContent>
        <TabsContent
          value="documentos"
          className="flex-1 min-h-0 mt-0 outline-none overflow-y-auto"
        >
          <RegistrosFrota recurso="despesas-veiculo" titulo="IPVA, seguro e taxas" />
        </TabsContent>
        <TabsContent value="custos" className="flex-1 min-h-0 mt-0 outline-none overflow-y-auto">
          <CustosFrota />
        </TabsContent>
      </Tabs>

      {/* MODALS */}
      <FazendaFormSheet
        isOpen={isFazendaSheetOpen}
        onClose={() => setIsFazendaSheetOpen(false)}
        fazenda={editingFazenda}
        onSuccess={() => mutateFazendas()}
      />

      {activeFazendaId && (
        <TalhaoFormDialog
          isOpen={isTalhaoDialogOpen}
          onClose={() => setIsTalhaoDialogOpen(false)}
          fazendaId={activeFazendaId}
          talhao={editingTalhao}
          onSuccess={() => mutateTalhoes()}
        />
      )}

      <Dialog open={isDeleteConfirmOpen} onOpenChange={setIsDeleteConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar remoção</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja remover este{" "}
              {itemToDelete?.type === "fazenda" ? "fazenda" : "talhão"}? Esta ação não pode ser
              desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteConfirmOpen(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Remover
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog de Nova Máquina controlado pela página */}
      {activeFazendaId && !isAllFazendas(activeFazendaId) && (
        <MaquinaFormDialog
          isOpen={isMaquinaFormOpen}
          onClose={() => setIsMaquinaFormOpen(false)}
          maquina={null}
          fazendaId={activeFazendaId}
          onSuccess={() => {
            setIsMaquinaFormOpen(false);
            // Revalidar a lista de máquinas no SWR
            mutate(`/patrimonio/maquinas?fazenda_id=${activeFazendaId}`);
          }}
        />
      )}
    </div>
  );
}
