import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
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
} from "lucide-react";
import { RegistrosFrota } from "@/components/frota/RegistrosFrota";
import { HorimetroPainel } from "@/components/frota/HorimetroPainel";
import { CustosFrota } from "@/components/frota/CustosFrota";
import { useAppStore, isAllFazendas } from "@/lib/store";
import { MaquinasGrid } from "@/components/patrimonio/MaquinasGrid";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FazendaFormSheet } from "@/components/patrimonio/FazendaFormSheet";
import { TalhaoFormDialog } from "@/components/patrimonio/TalhaoFormDialog";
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
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/patrimonio")({
  component: PatrimonioPage,
});

function PatrimonioPage() {
  const { activeFazendaId, setActiveFazendaId } = useAppStore();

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
    <div className="space-y-6 pb-12 flex flex-col h-[calc(100vh-theme('spacing.16')-48px)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-foreground tracking-wide uppercase">
          Gestão de Patrimônio
        </h2>
      </div>

      <Tabs defaultValue="propriedades" className="flex-1 flex flex-col min-h-0">
        <TabsList className="bg-muted p-1 rounded-xl h-auto min-h-12 mb-4 shrink-0 flex flex-wrap justify-start w-full sm:w-fit">
          {[
            { v: "propriedades", rot: "Fazendas e Talhões", Icon: Layers },
            { v: "maquinas", rot: "Máquinas e Equipamentos", Icon: Users },
            { v: "manutencao", rot: "Histórico/Manutenção", Icon: Wrench },
            { v: "abastecimentos", rot: "Abastecimentos", Icon: Fuel },
            { v: "horimetro", rot: "Horímetro", Icon: Gauge },
            { v: "compras", rot: "Compras", Icon: ShoppingCart },
            { v: "custos", rot: "Custos", Icon: BarChart3 },
          ].map(({ v, rot, Icon }) => (
            <TabsTrigger
              key={v}
              value={v}
              className="rounded-lg px-4 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow text-sm font-medium tracking-wide flex items-center gap-2"
            >
              <Icon className="w-4 h-4" /> {rot}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent
          value="propriedades"
          className="flex-1 min-h-0 mt-0 outline-none flex flex-col lg:flex-row gap-4 lg:gap-6 overflow-auto lg:overflow-hidden"
        >
          {/* Map Area */}
          <div className="min-h-[280px] flex-1 border border-border rounded-xl overflow-hidden relative bg-muted">
            <FarmMapLazy activeFazendaId={activeFazendaId} />
          </div>

          {/* Side Panel */}
          <Card
            className={`w-full lg:w-80 shrink-0 flex flex-col transition-all duration-300 ${activeFazendaId ? "opacity-100 translate-x-0" : "opacity-0 translate-x-4 pointer-events-none"}`}
          >
            {selectedFazenda ? (
              <>
                <CardHeader className="p-4 border-b">
                  <div className="flex items-start justify-between">
                    <div className="space-y-1">
                      <CardTitle className="text-sm font-bold uppercase tracking-wide truncate pr-2">
                        {selectedFazenda.nome}
                      </CardTitle>
                      <div className="flex items-center text-xs text-muted-foreground">
                        <MapPin className="w-3 h-3 mr-1 shrink-0" />
                        <span className="truncate">{selectedFazenda.localizacao}</span>
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => handleEditFazenda(selectedFazenda)}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive"
                        onClick={() => confirmDelete(selectedFazenda.id, "fazenda")}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between bg-muted/50 p-2 rounded border border-border/50">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground">
                      Área Total
                    </span>
                    <span className="font-mono text-xs font-bold">
                      {formatHectares(selectedFazenda.area_total_hectares)}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="p-4 flex-1 flex flex-col min-h-0">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Talhões
                    </h4>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleNewTalhao}
                      className="h-6 text-[10px] uppercase font-bold gap-1"
                    >
                      <Plus className="w-3 h-3" /> Adicionar
                    </Button>
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                    {loadingTalhoes ? (
                      [...Array(3)].map((_, i) => <Skeleton key={i} className="h-14 w-full" />)
                    ) : talhoes && talhoes.length > 0 ? (
                      talhoes.map((t) => (
                        <div
                          key={t.id}
                          className="group p-3 rounded-lg border border-border bg-card/50 hover:bg-card hover:border-sidebar-primary/50 transition-all"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-bold text-foreground truncate max-w-[120px]">
                              {t.nome}
                            </span>
                            <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                onClick={() => handleEditTalhao(t)}
                              >
                                <Edit2 className="w-3 h-3" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-destructive"
                                onClick={() => confirmDelete(t.id, "talhao")}
                              >
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            </div>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-mono text-muted-foreground">
                              {formatHectares(t.area_hectares)}
                            </span>
                            <Button variant="link" size="sm" className="h-fit p-0 text-[10px] h-4">
                              Ver Detalhes
                            </Button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-8 text-muted-foreground italic text-xs">
                        Nenhum talhão cadastrado.
                      </div>
                    )}
                  </div>
                </CardContent>
              </>
            ) : (
              <div className="flex-1 flex flex-center items-center justify-center p-6 text-center text-muted-foreground text-xs italic">
                Selecione uma fazenda no mapa ou no filtro para gerenciar talhões.
              </div>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="maquinas" className="flex-1 min-h-0 mt-0 outline-none overflow-y-auto">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                Máquinas e Equipamentos
              </h3>
              <Button
                size="sm"
                onClick={() => setIsMaquinaFormOpen(true)}
                disabled={!activeFazendaId || isAllFazendas(activeFazendaId)}
                title={
                  isAllFazendas(activeFazendaId)
                    ? "Selecione uma fazenda específica para adicionar máquinas"
                    : undefined
                }
                className="gap-2 uppercase font-bold text-[10px] h-9 bg-sidebar-primary text-sidebar-primary-foreground shadow-sm disabled:opacity-50"
              >
                <Plus className="w-4 h-4" /> Nova Máquina
              </Button>
            </div>
            <MaquinasGrid />
          </div>
        </TabsContent>
        <TabsContent value="abastecimentos" className="flex-1 min-h-0 mt-0 outline-none overflow-y-auto space-y-8">
          <RegistrosFrota recurso="abastecimentos" escopo="veiculos" titulo="Abastecimento de veículos" />
          <RegistrosFrota recurso="abastecimentos" escopo="nao_veiculos" titulo="Combustível por máquina" />
        </TabsContent>
        <TabsContent value="manutencao" className="flex-1 min-h-0 mt-0 outline-none overflow-y-auto">
          <RegistrosFrota recurso="manutencoes" titulo="Histórico de manutenção" />
        </TabsContent>
        <TabsContent value="horimetro" className="flex-1 min-h-0 mt-0 outline-none overflow-y-auto">
          <HorimetroPainel />
        </TabsContent>
        <TabsContent value="compras" className="flex-1 min-h-0 mt-0 outline-none overflow-y-auto space-y-8">
          <RegistrosFrota recurso="compras-combustivel" titulo="Compras de diesel e combustível" />
          <RegistrosFrota recurso="compras-insumos" titulo="Compras de óleos, lubrificantes e insumos" />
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
            <DialogTitle className="uppercase tracking-wide">Confirmar Remoção</DialogTitle>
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
            <Button
              variant="destructive"
              onClick={handleDelete}
              className="uppercase font-bold tracking-wide"
            >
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
