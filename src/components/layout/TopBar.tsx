import { useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { useAppStore } from "@/lib/store";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FazendaFormSheet } from "@/components/patrimonio/FazendaFormSheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

interface Fazenda {
  id: string;
  nome: string;
}

const TITULOS: Record<string, string> = {
  dashboard: "Dashboard",
  financeiro: "Financeiro",
  producao: "Produção",
  patrimonio: "Patrimônio",
  estoque: "Estoque",
  nfe: "NF-e Recebidas",
  funcionarios: "Funcionários",
  usuarios: "Usuários",
};

export function TopBar() {
  const { pathname } = useLocation();
  const { activeFazendaId, setActiveFazendaId } = useAppStore();
  const [isFazendaSheetOpen, setIsFazendaSheetOpen] = useState(false);

  const segmento = pathname.split("/")[1] ?? "";
  const pageTitle =
    pathname === "/"
      ? "Visão Geral"
      : (TITULOS[segmento] ?? segmento.charAt(0).toUpperCase() + segmento.slice(1));

  const { data: fazendas, isLoading, mutate } = useSWR<Fazenda[]>("/fazendas", apiFetch);

  // Setar primeira fazenda como ativa se não houver (nunca setar 'all' por padrão)
  useEffect(() => {
    if (fazendas && fazendas.length > 0 && !activeFazendaId) {
      setActiveFazendaId(fazendas[0]!.id);
    }
  }, [fazendas, activeFazendaId, setActiveFazendaId]);

  return (
    <header className="z-10 flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-6">
      <h1 className="text-xl font-semibold text-foreground">{pageTitle}</h1>

      <div className="flex items-center space-x-4">
        <span className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Fazenda Ativa
        </span>
        {isLoading ? (
          <Skeleton className="h-10 w-[200px]" />
        ) : (
          <Select value={activeFazendaId || ""} onValueChange={(val) => setActiveFazendaId(val)}>
            <SelectTrigger className="w-[220px] bg-background">
              <SelectValue placeholder="Selecione..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                <span className="flex items-center gap-2 font-semibold">🌐 Todas as Fazendas</span>
              </SelectItem>
              {fazendas?.map((fazenda) => (
                <SelectItem key={fazenda.id} value={fazenda.id}>
                  {fazenda.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Button
          size="sm"
          onClick={() => setIsFazendaSheetOpen(true)}
          className="h-9 gap-2 bg-sidebar-primary px-4 text-[10px] font-bold uppercase text-sidebar-primary-foreground shadow-sm"
        >
          <Plus className="h-4 w-4" /> Nova Fazenda
        </Button>
      </div>

      <FazendaFormSheet
        isOpen={isFazendaSheetOpen}
        onClose={() => setIsFazendaSheetOpen(false)}
        fazenda={null}
        onSuccess={() => mutate()}
      />
    </header>
  );
}
