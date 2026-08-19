import { Link } from "@tanstack/react-router";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { useAppStore, useEffectiveFazendaId } from "@/lib/store";
import { Maquina } from "@/types";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/utils";
import { Tractor, TrendingDown, Gauge, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

import { MaquinaFormDialog } from "./MaquinaFormDialog";
import { useState } from "react";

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
    return <div className="p-8 text-center text-muted-foreground">Selecione uma fazenda</div>;
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-end">
          <Skeleton className="h-10 w-40" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(6)].map((_, i) => (
            <Skeleton key={i} className="h-48 w-full rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 border border-dashed border-border rounded-xl">
        <Tractor className="w-12 h-12 text-muted-foreground mb-4 opacity-50" />
        <p className="text-muted-foreground font-medium">Nenhuma máquina cadastrada.</p>
        <p className="text-xs text-muted-foreground mt-1">
          Use o botão &quot;Nova Máquina&quot; acima para adicionar.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {data.map((maquina) => {
          const valueLost = maquina.valor_inicial - maquina.valor_atual;
          const depPerc = maquina.valor_inicial > 0 ? (valueLost / maquina.valor_inicial) * 100 : 0;

          return (
            <Link
              key={maquina.id}
              to="/patrimonio/maquinas/$id"
              params={{ id: maquina.id }}
              className="block"
            >
              <Card className="flex flex-col hover:border-sidebar-primary/50 hover:shadow-md transition-all cursor-pointer group h-full">
                <CardContent className="p-5 flex-1">
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex gap-1">
                      <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center group-hover:bg-sidebar-primary/10 transition-colors">
                        <Tractor className="w-5 h-5 text-sidebar-primary" />
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={(e) => handleEdit(e, maquina)}
                      >
                        <Plus className="w-4 h-4" />
                      </Button>
                    </div>
                    <span className="text-xs font-mono bg-muted/50 text-muted-foreground px-2 py-1 rounded border border-border">
                      {maquina.tipo}
                    </span>
                  </div>

                  <h3 className="font-semibold text-lg text-foreground mb-1 group-hover:text-sidebar-primary transition-colors">
                    {maquina.nome}
                  </h3>

                  <div className="mt-6 space-y-3">
                    <div>
                      <span className="text-xs uppercase tracking-wide text-muted-foreground font-semibold block mb-1">
                        Valor Atual
                      </span>
                      <div className="text-xl font-mono font-medium text-foreground">
                        {formatCurrency(maquina.valor_atual)}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center text-muted-foreground">
                        <Gauge className="w-4 h-4 mr-1.5" />
                        <span className="font-mono">
                          {maquina.km_atual.toLocaleString("pt-BR")} km
                        </span>
                      </div>
                      <div className="flex items-center text-destructive font-medium bg-destructive/10 px-2 py-0.5 rounded text-xs">
                        <TrendingDown className="w-3 h-3 mr-1" />-{depPerc.toFixed(1)}%
                      </div>
                    </div>
                  </div>
                </CardContent>

                <div className="h-1.5 w-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-destructive transition-all"
                    style={{ width: `${Math.min(depPerc, 100)}%` }}
                  />
                </div>

                <CardFooter className="p-3 bg-muted/20 border-t border-border flex justify-between items-center">
                  <span className="text-xs text-muted-foreground">
                    Inicial: {formatCurrency(maquina.valor_inicial)}
                  </span>
                </CardFooter>
              </Card>
            </Link>
          );
        })}
      </div>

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
