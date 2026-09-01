import { useState } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { useAppStore } from "@/lib/store";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FolhaPagamento } from "@/types";
import { Skeleton } from "@/components/ui/skeleton";

export function FuncionariosFolha() {
  const { activeFazendaId } = useAppStore();
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  const [mes, setMes] = useState(currentMonth.toString());
  const [ano, setAno] = useState(currentYear.toString());
  const [generating, setGenerating] = useState(false);

  const queryStr = `?fazenda_id=${activeFazendaId}&mes=${mes}&ano=${ano}`;
  const {
    data: folha,
    isLoading,
    mutate,
  } = useSWR<FolhaPagamento[]>(activeFazendaId ? `/funcionarios/folha${queryStr}` : null, apiFetch);

  const handleGerarFolha = async () => {
    if (!activeFazendaId) return;
    setGenerating(true);
    try {
      await apiFetch("/funcionarios/folha/gerar", {
        method: "POST",
        body: JSON.stringify({
          fazenda_id: activeFazendaId,
          mes: parseInt(mes),
          ano: parseInt(ano),
        }),
      });
      mutate();
    } catch {
      alert("Erro ao gerar folha de pagamento");
    } finally {
      setGenerating(false);
    }
  };

  if (!activeFazendaId)
    return <div className="p-8 text-center text-muted-foreground">Selecione uma fazenda</div>;

  return (
    <div className="bg-card border border-border rounded-xl flex flex-col h-full overflow-hidden">
      {/* Header Actions */}
      <div className="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-muted/20 shrink-0">
        <div className="flex flex-wrap gap-3">
          <Select value={mes} onValueChange={setMes}>
            <SelectTrigger className="w-[120px] bg-background">
              <SelectValue placeholder="Mês" />
            </SelectTrigger>
            <SelectContent>
              {[...Array(12)].map((_, i) => (
                <SelectItem key={i + 1} value={(i + 1).toString()}>
                  Mês {i + 1}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={ano} onValueChange={setAno}>
            <SelectTrigger className="w-[100px] bg-background">
              <SelectValue placeholder="Ano" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="2024">2024</SelectItem>
              <SelectItem value="2025">2025</SelectItem>
              <SelectItem value="2026">2026</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Button
          onClick={handleGerarFolha}
          disabled={generating || (folha && folha.length > 0)}
          className="font-semibold uppercase tracking-wide bg-primary text-primary-foreground"
        >
          {generating ? "Gerando..." : "Gerar Folha do Mês"}
        </Button>
      </div>

      {/* Table Content */}
      <div className="rolagem-x flex-1 overflow-auto">
        {isLoading ? (
          <div className="p-4 space-y-4">
            <Skeleton className="w-full h-12" />
            <Skeleton className="w-full h-12" />
            <Skeleton className="w-full h-12" />
          </div>
        ) : !folha || folha.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground text-sm font-medium">
            Nenhuma folha de pagamento gerada para {mes}/{ano}.
          </div>
        ) : (
          <table className="w-full min-w-[640px] text-sm text-left">
            <thead className="text-xs uppercase tracking-wide text-muted-foreground bg-muted sticky top-0">
              <tr>
                <th className="py-3 px-4 font-semibold">Funcionário</th>
                <th className="py-3 px-4 font-semibold text-right">Salário Bruto</th>
                <th className="py-3 px-4 font-semibold text-right text-destructive">Descontos</th>
                <th className="py-3 px-4 font-semibold text-right text-agro-green">
                  Salário Líquido
                </th>
                <th className="py-3 px-4 font-semibold text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {folha.map((item) => (
                <tr
                  key={item.id}
                  className="border-b border-border hover:bg-muted/30 transition-colors"
                >
                  <td className="py-3 px-4 font-medium text-foreground">
                    {item.funcionario_nome ?? `${item.funcionario_id.substring(0, 8)}...`}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-muted-foreground">
                    {formatCurrency(item.salario_bruto)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-destructive">
                    {formatCurrency(item.descontos)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-foreground">
                    {formatCurrency(item.salario_liquido)}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span
                      className={`text-xs px-2 py-1 rounded-full uppercase tracking-wide font-bold ${
                        item.status === "pago"
                          ? "bg-agro-green/20 text-agro-green"
                          : "bg-destructive/10 text-destructive"
                      }`}
                    >
                      {item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
