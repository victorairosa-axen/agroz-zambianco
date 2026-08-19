import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

interface InsumosCompradosProps {
  queryStr: string;
}

interface InsumoComprado {
  insumo_nome: string;
  unidade: string;
  quantidade_total: number;
  valor_total: number;
}

export function ActivityFeed({ queryStr }: InsumosCompradosProps) {
  const { data, isLoading, error } = useSWR<InsumoComprado[]>(
    `/dashboard/insumos-comprados${queryStr}`,
    apiFetch,
  );

  if (error) {
    return (
      <div className="p-4 flex items-center justify-center h-full text-sm text-destructive font-medium bg-destructive/10">
        Erro ao carregar insumos comprados. Tente novamente mais tarde.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="p-4 space-y-4">
        {[...Array(5)].map((_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center">
        <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
          <span className="text-muted-foreground font-mono">0</span>
        </div>
        <p className="text-sm font-medium text-foreground">Nenhum insumo comprado no período.</p>
        <p className="text-xs text-muted-foreground mt-1">Ajuste os filtros de ano ou mês.</p>
      </div>
    );
  }

  return (
    <div className="w-full">
      <table className="w-full text-sm text-left">
        <thead className="text-xs uppercase tracking-wide text-muted-foreground bg-muted/50 sticky top-0">
          <tr>
            <th className="py-2 px-4 font-semibold">Insumo</th>
            <th className="py-2 px-4 font-semibold text-right">Qtd</th>
            <th className="py-2 px-4 font-semibold text-right">Total (R$)</th>
          </tr>
        </thead>
        <tbody>
          {data.slice(0, 15).map((item, idx) => (
            <tr key={idx} className="border-b border-border hover:bg-muted/30 transition-colors">
              <td className="py-2 px-4 font-medium text-foreground">{item.insumo_nome}</td>
              <td className="py-2 px-4 text-right">
                <span className="font-mono text-muted-foreground">{item.quantidade_total}</span>
                <span className="text-xs text-muted-foreground ml-1">{item.unidade}</span>
              </td>
              <td className="py-2 px-4 text-right font-mono text-foreground">
                {formatCurrency(Number(item.valor_total || 0))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
