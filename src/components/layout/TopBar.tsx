import { useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { useAppStore } from "@/lib/store";
import { LogOut, Menu, Plus } from "lucide-react";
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
import { supabase } from "@/integrations/supabase/client";
import { sair } from "@/lib/sessao";

interface Fazenda {
  id: string;
  nome: string;
}

const TITULOS: Record<string, string> = {
  dashboard: "Dashboard",
  financeiro: "Financeiro",
  producao: "Produção",
  patrimonio: "Patrimônio e frota",
  estoque: "Estoque",
  nfe: "NF-e Recebidas",
  funcionarios: "Funcionários e folha",
  usuarios: "Usuários",
  ajustes: "Ajustes",
};

export function TopBar({ aoAbrirMenu }: { aoAbrirMenu?: () => void } = {}) {
  const { pathname } = useLocation();
  const { activeFazendaId, setActiveFazendaId } = useAppStore();
  const [isFazendaSheetOpen, setIsFazendaSheetOpen] = useState(false);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setEmail(data.session?.user.email ?? null))
      .catch(() => setEmail(null));
  }, []);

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
    <header className="z-10 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-[var(--sup-linha)] bg-[rgba(255,255,255,.78)] px-3 backdrop-blur-xl backdrop-saturate-150 md:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={aoAbrirMenu}
          aria-label="Abrir menu"
          className="lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <h1 className="truncate font-display text-base font-bold tracking-tight text-ink md:text-xl">
          {pageTitle}
        </h1>
      </div>

      <div className="flex shrink-0 items-center gap-2 md:gap-4">
        <span className="hidden text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3 lg:inline">
          Fazenda Ativa
        </span>
        {isLoading ? (
          <Skeleton className="h-10 w-[130px] md:w-[200px]" />
        ) : (
          <Select value={activeFazendaId || ""} onValueChange={(val) => setActiveFazendaId(val)}>
            <SelectTrigger className="w-[140px] rounded-xl bg-surface md:w-[220px]">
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
          aria-label="Nova fazenda"
          className="h-9 gap-2 px-3 text-xs md:px-4"
        >
          <Plus className="h-4 w-4" /> <span className="hidden md:inline">Nova fazenda</span>
        </Button>

        <span className="hidden max-w-[180px] truncate text-xs text-ink-3 xl:inline">{email}</span>
        <Button variant="ghost" size="icon" onClick={sair} aria-label="Sair" title="Sair">
          <LogOut className="h-4 w-4" />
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
