import { useEffect } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { useAppStore } from "@/lib/store";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface FiltroState {
  talhao_id: string | null;
  safra_id: string | null;
  cultivo_id: string | null;
  ano: string | null;
  meses: number[];
  data_inicio: string | null;
  data_fim: string | null;
}

interface FiltrosFazendaProps {
  filtros: FiltroState;
  onChange: (key: keyof FiltroState, value: string | number | number[] | null) => void;
  showMeses?: boolean;
  showAno?: boolean;
  showDateRange?: boolean;
}

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export function FiltrosFazenda({
  filtros,
  onChange,
  showMeses = false,
  showAno = false,
  showDateRange = false,
}: FiltrosFazendaProps) {
  const { activeFazendaId } = useAppStore();

  const { data: talhoes } = useSWR(
    activeFazendaId ? `/talhoes?fazenda_id=${activeFazendaId}` : null,
    apiFetch,
  );
  const { data: safras } = useSWR("/safras", apiFetch);
  const { data: cultivos } = useSWR("/cultivos", apiFetch);

  // Reset local filters if activeFazendaId changes
  useEffect(() => {
    onChange("talhao_id", null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFazendaId]);

  const toggleMes = (mesIdx: number) => {
    const isSelected = filtros.meses.includes(mesIdx);
    if (isSelected) {
      onChange(
        "meses",
        filtros.meses.filter((m) => m !== mesIdx),
      );
    } else {
      onChange("meses", [...filtros.meses, mesIdx]);
    }
  };

  return (
    <div className="bg-card border border-border rounded-xl p-4 mb-6 shadow-sm sticky top-0 z-10">
      <div className="flex flex-wrap items-end gap-4">
        {/* Talhão */}
        <div className="flex-1 min-w-[200px]">
          <span className="text-xs uppercase tracking-wide text-muted-foreground font-semibold mb-1.5 block">
            Talhão
          </span>
          <Select
            value={filtros.talhao_id || "todos"}
            onValueChange={(val) => onChange("talhao_id", val === "todos" ? null : val)}
            disabled={!activeFazendaId}
          >
            <SelectTrigger className="bg-background">
              <SelectValue placeholder="Todos os talhões" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os talhões</SelectItem>
              {(talhoes as { id: string; nome: string }[])?.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Safra */}
        <div className="flex-1 min-w-[200px]">
          <span className="text-xs uppercase tracking-wide text-muted-foreground font-semibold mb-1.5 block">
            Safra
          </span>
          <Select
            value={filtros.safra_id || "todas"}
            onValueChange={(val) => onChange("safra_id", val === "todas" ? null : val)}
          >
            <SelectTrigger className="bg-background">
              <SelectValue placeholder="Todas as safras" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas as safras</SelectItem>
              {(safras as { id: string; nome: string }[])?.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Cultivo */}
        <div className="flex-1 min-w-[200px]">
          <span className="text-xs uppercase tracking-wide text-muted-foreground font-semibold mb-1.5 block">
            Cultivo
          </span>
          <Select
            value={filtros.cultivo_id || "todos"}
            onValueChange={(val) => onChange("cultivo_id", val === "todos" ? null : val)}
          >
            <SelectTrigger className="bg-background">
              <SelectValue placeholder="Todos os cultivos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os cultivos</SelectItem>
              {(cultivos as { id: string; nome: string }[])?.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Ano */}
        {showAno && (
          <div className="w-[120px]">
            <span className="text-xs uppercase tracking-wide text-muted-foreground font-semibold mb-1.5 block">
              Ano
            </span>
            <Select
              value={filtros.ano || "todos"}
              onValueChange={(val) => onChange("ano", val === "todos" ? null : val)}
            >
              <SelectTrigger className="bg-background">
                <SelectValue placeholder="Ano" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="2023">2023</SelectItem>
                <SelectItem value="2024">2024</SelectItem>
                <SelectItem value="2025">2025</SelectItem>
                <SelectItem value="2026">2026</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {/* Meses Toggles */}
      {showMeses && (
        <div className="mt-4 pt-4 border-t border-border">
          <span className="text-xs uppercase tracking-wide text-muted-foreground font-semibold mb-2 block">
            Meses
          </span>
          <div className="flex flex-wrap gap-2">
            {MESES.map((mes, idx) => {
              const mesNumber = idx + 1;
              const isSelected = filtros.meses.includes(mesNumber);
              return (
                <button
                  key={mes}
                  onClick={() => toggleMes(mesNumber)}
                  className={cn(
                    "px-3 py-1 text-sm font-medium rounded-md transition-colors border",
                    isSelected
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-foreground hover:bg-muted border-border",
                  )}
                >
                  {mes}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Date Range (Inicio / Fim) */}
      {showDateRange && (
        <div className="mt-4 pt-4 border-t border-border flex gap-4">
          <div className="flex-1 min-w-[200px]">
            <span className="text-xs uppercase tracking-wide text-muted-foreground font-semibold mb-1.5 block">
              Data Início
            </span>
            <input
              type="date"
              value={filtros.data_inicio || ""}
              onChange={(e) => onChange("data_inicio", e.target.value || null)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <span className="text-xs uppercase tracking-wide text-muted-foreground font-semibold mb-1.5 block">
              Data Fim
            </span>
            <input
              type="date"
              value={filtros.data_fim || ""}
              onChange={(e) => onChange("data_fim", e.target.value || null)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>
        </div>
      )}
    </div>
  );
}
