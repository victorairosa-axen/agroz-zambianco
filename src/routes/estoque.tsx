import { useState, useEffect, useRef, useCallback } from "react";
import { createFileRoute } from "@tanstack/react-router";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { useAppStore, isAllFazendas } from "@/lib/store";
import { FiltrosFazenda, type FiltroState } from "@/components/shared/FiltrosFazenda";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { AlertCircle, Plus, ArrowDownCircle, ArrowRightLeft, PackageCheck } from "lucide-react";
import { ModalApropriacao } from "@/components/estoque/ModalApropriacao";
import { InsumosCadastro } from "@/components/estoque/InsumosCadastro";
import type { Talhao } from "@/types";
import { formatCurrency, formatDataBR } from "@/lib/utils";

interface EstoqueItem {
  id: string;
  fazenda: string;
  talhao: string;
  talhao_id: string | null;
  insumo: string;
  unidade: string;
  qtd_estoque: number;
  qtd_orcada: number;
  qtd_consumida: number;
  alerta_estouro: boolean;
}

interface Movimentacao {
  id: string;
  tipo: "entrada" | "saida" | "apropriacao";
  quantidade: number;
  valor_unitario: number | null;
  valor_total: number | null;
  data_movimentacao: string;
  obs: string | null;
  insumo: string;
  unidade: string;
  talhao_id: string | null;
}

const TIPO_LABELS: Record<string, { label: string; color: string }> = {
  entrada: { label: "Entrada", color: "text-agro-green bg-agro-green/10" },
  saida: { label: "Saída", color: "text-destructive bg-destructive/10" },
  apropriacao: { label: "Apropriação", color: "text-agro-amber bg-agro-amber/10" },
};

export const Route = createFileRoute("/estoque")({
  component: EstoquePage,
});

function EstoquePage() {
  const { activeFazendaId } = useAppStore();
  const [filtros, setFiltros] = useState<FiltroState>({
    talhao_id: null,
    safra_id: null,
    cultivo_id: null,
    ano: null,
    meses: [],
    data_inicio: null,
    data_fim: null,
  });

  const [debouncedFiltros, setDebouncedFiltros] = useState(filtros);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleFiltroChange = useCallback(
    (key: keyof FiltroState, value: string | number | number[] | null) => {
      setFiltros((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setDebouncedFiltros(filtros), 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [filtros]);

  const buildQuery = (extra?: Record<string, string>) => {
    const params = new URLSearchParams();
    // Não filtra por fazenda quando "Todas" está selecionado
    if (activeFazendaId && !isAllFazendas(activeFazendaId))
      params.append("fazenda_id", activeFazendaId);
    if (debouncedFiltros.talhao_id) params.append("talhao_id", debouncedFiltros.talhao_id);
    if (debouncedFiltros.safra_id) params.append("safra_id", debouncedFiltros.safra_id);
    if (debouncedFiltros.cultivo_id) params.append("cultivo_id", debouncedFiltros.cultivo_id);
    if (extra) Object.entries(extra).forEach(([k, v]) => params.append(k, v));
    return params.toString() ? `?${params.toString()}` : "";
  };

  const {
    data: estoque,
    isLoading: estoqueLoading,
    mutate: mutateEstoque,
  } = useSWR<EstoqueItem[]>(activeFazendaId ? `/estoque${buildQuery()}` : null, apiFetch);

  const {
    data: movimentacoes,
    isLoading: movLoading,
    mutate: mutateMovs,
  } = useSWR<Movimentacao[]>(
    activeFazendaId ? `/estoque/movimentacoes${buildQuery({ tipo: "apropriacao" })}` : null,
    apiFetch,
  );

  const { data: alertas } = useSWR<unknown[]>(
    activeFazendaId && !isAllFazendas(activeFazendaId)
      ? `/estoque/alertas?fazenda_id=${activeFazendaId}`
      : `/estoque/alertas`,
    apiFetch,
  );

  const { data: talhoesList } = useSWR<Talhao[]>(
    activeFazendaId ? `/talhoes?fazenda_id=${activeFazendaId}` : null,
    apiFetch,
  );
  const talhaoNameMap = new Map<string, string>();
  talhoesList?.forEach((t) => talhaoNameMap.set(t.id, t.nome));

  const [modalApropriacao, setModalApropriacao] = useState(false);

  const resolveTalhaoName = (item: EstoqueItem): { name: string; isMuted: boolean } => {
    if (item.talhao && item.talhao !== "Geral" && item.talhao !== "") {
      return { name: item.talhao, isMuted: false };
    }
    if (item.talhao_id) {
      const found = talhaoNameMap.get(item.talhao_id);
      if (found) return { name: found, isMuted: false };
    }
    return { name: "— Geral", isMuted: true };
  };

  const formatQty = (value: number | undefined | null, unit: string) =>
    `${(value ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${unit}`;

  const handleApropriacaoSuccess = () => {
    mutateEstoque();
    mutateMovs();
  };

  return (
    <div className="space-y-6 pb-12 flex flex-col h-[calc(100vh-theme('spacing.16')-48px)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-foreground tracking-wide">Controle de Insumos</h2>
        <Button
          onClick={() => setModalApropriacao(true)}
          className="gap-2 font-semibold uppercase tracking-wide bg-primary text-primary-foreground"
        >
          <Plus className="w-4 h-4" /> Apropriar Insumo
        </Button>
      </div>

      <FiltrosFazenda filtros={filtros} onChange={handleFiltroChange} />

      {/* Alertas Banner */}
      {Array.isArray(alertas) && alertas.length > 0 && (
        <div className="bg-destructive/10 border border-destructive/20 rounded-xl p-4 flex items-start gap-3 shrink-0">
          <AlertCircle className="w-5 h-5 text-destructive mt-0.5" />
          <div>
            <h4 className="text-sm font-semibold text-destructive uppercase tracking-wide">
              Atenção: Estouro de Orçamento de Insumos
            </h4>
            <p className="text-sm text-destructive/80 mt-1 font-medium">
              {alertas.length} insumo(s) registraram consumo superior ao valor inicialmente orçado.
              Reveja o planejamento.
            </p>
          </div>
        </div>
      )}

      <Tabs defaultValue="estoque" className="flex-1 flex flex-col min-h-0">
        <TabsList className="bg-muted p-1 rounded-xl h-11 mb-4 shrink-0 w-full sm:w-fit">
          <TabsTrigger
            value="estoque"
            className="rounded-lg px-5 data-[state=active]:bg-background data-[state=active]:shadow text-sm font-medium tracking-wide flex items-center gap-2"
          >
            <PackageCheck className="w-4 h-4" /> Estoque
          </TabsTrigger>
          <TabsTrigger
            value="apropriados"
            className="rounded-lg px-5 data-[state=active]:bg-background data-[state=active]:shadow text-sm font-medium tracking-wide flex items-center gap-2"
          >
            <ArrowRightLeft className="w-4 h-4" /> Insumos Apropriados
          </TabsTrigger>
          <TabsTrigger
            value="cadastro"
            className="rounded-lg px-5 data-[state=active]:bg-background data-[state=active]:shadow text-sm font-medium tracking-wide flex items-center gap-2"
          >
            <Plus className="w-4 h-4" /> Cadastro de Insumos
          </TabsTrigger>
        </TabsList>

        {/* ABA: ESTOQUE */}
        <TabsContent value="estoque" className="flex-1 min-h-0 mt-0 outline-none">
          <div className="bg-card border border-border rounded-xl flex flex-col h-full overflow-hidden">
            <div className="flex-1 overflow-auto">
              {!activeFazendaId ? (
                <div className="p-8 text-center text-muted-foreground">Selecione uma fazenda</div>
              ) : estoqueLoading ? (
                <div className="p-4 space-y-3">
                  {[...Array(5)].map((_, i) => (
                    <Skeleton key={i} className="w-full h-12" />
                  ))}
                </div>
              ) : !estoque || estoque.length === 0 ? (
                <div className="p-12 text-center text-muted-foreground text-sm font-medium">
                  Nenhum insumo no estoque. Valide uma nota fiscal para adicionar itens.
                </div>
              ) : (
                <table className="w-full min-w-[720px] text-sm text-left">
                  <thead className="text-xs uppercase tracking-wide text-muted-foreground bg-muted sticky top-0">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Talhão</th>
                      <th className="py-3 px-4 font-semibold">Insumo</th>
                      <th className="py-3 px-4 font-semibold text-right">Qtd. Orçada</th>
                      <th className="py-3 px-4 font-semibold text-right">Qtd. Consumida</th>
                      <th className="py-3 px-4 font-semibold text-right text-agro-green">
                        Estoque Atual
                      </th>
                      <th className="py-3 px-4 font-semibold text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {estoque.map((item, idx) => {
                      const percentConsumido =
                        item.qtd_orcada > 0 ? (item.qtd_consumida / item.qtd_orcada) * 100 : 0;
                      const talhaoInfo = resolveTalhaoName(item);
                      let statusColor = "bg-agro-green/10 text-agro-green";
                      if (item.alerta_estouro) statusColor = "bg-destructive/10 text-destructive";
                      else if (percentConsumido > 80)
                        statusColor = "bg-agro-amber/10 text-agro-amber";

                      return (
                        <tr
                          key={idx}
                          className="border-b border-border hover:bg-muted/30 transition-colors"
                        >
                          <td
                            className={`py-3 px-4 font-medium ${talhaoInfo.isMuted ? "text-muted-foreground italic" : "text-foreground"}`}
                          >
                            {talhaoInfo.name}
                          </td>
                          <td className="py-3 px-4 text-foreground">{item.insumo}</td>
                          <td className="py-3 px-4 text-right font-mono text-muted-foreground">
                            {formatQty(item.qtd_orcada, item.unidade)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-muted-foreground">
                            {formatQty(item.qtd_consumida, item.unidade)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-foreground">
                            {formatQty(item.qtd_estoque, item.unidade)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`text-xs px-2 py-1 rounded uppercase tracking-wide font-bold ${statusColor}`}
                            >
                              {item.alerta_estouro
                                ? "Estourou"
                                : percentConsumido > 80
                                  ? "Em Alerta"
                                  : "Normal"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </TabsContent>

        {/* ABA: INSUMOS APROPRIADOS */}
        <TabsContent value="apropriados" className="flex-1 min-h-0 mt-0 outline-none">
          <div className="bg-card border border-border rounded-xl flex flex-col h-full overflow-hidden">
            <div className="flex-1 overflow-auto">
              {!activeFazendaId ? (
                <div className="p-8 text-center text-muted-foreground">Selecione uma fazenda</div>
              ) : movLoading ? (
                <div className="p-4 space-y-3">
                  {[...Array(5)].map((_, i) => (
                    <Skeleton key={i} className="w-full h-12" />
                  ))}
                </div>
              ) : !movimentacoes || movimentacoes.length === 0 ? (
                <div className="p-12 text-center text-muted-foreground text-sm font-medium">
                  Nenhuma apropriação registrada. Use "Apropriar Insumo" para registrar o uso em um
                  talhão.
                </div>
              ) : (
                <table className="w-full min-w-[720px] text-sm text-left">
                  <thead className="text-xs uppercase tracking-wide text-muted-foreground bg-muted sticky top-0">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Data</th>
                      <th className="py-3 px-4 font-semibold">Insumo</th>
                      <th className="py-3 px-4 font-semibold">Talhão Destino</th>
                      <th className="py-3 px-4 font-semibold text-right">Quantidade</th>
                      <th className="py-3 px-4 font-semibold text-right">Vlr. Total</th>
                      <th className="py-3 px-4 font-semibold">Tipo</th>
                      <th className="py-3 px-4 font-semibold">Obs.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movimentacoes.map((mov) => {
                      const tipoInfo = TIPO_LABELS[mov.tipo] || {
                        label: mov.tipo,
                        color: "text-muted-foreground bg-muted",
                      };
                      const talhaoNome = mov.talhao_id
                        ? talhaoNameMap.get(mov.talhao_id) || mov.talhao_id.slice(0, 8)
                        : "— Geral";

                      return (
                        <tr
                          key={mov.id}
                          className="border-b border-border hover:bg-muted/30 transition-colors"
                        >
                          <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                            {formatDataBR(mov.data_movimentacao)}
                          </td>
                          <td className="py-3 px-4 font-medium">{mov.insumo}</td>
                          <td className="py-3 px-4 text-muted-foreground">{talhaoNome}</td>
                          <td className="py-3 px-4 text-right font-mono">
                            {Number(mov.quantidade).toLocaleString("pt-BR", {
                              maximumFractionDigits: 2,
                            })}{" "}
                            {mov.unidade}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold">
                            {mov.valor_total ? formatCurrency(Number(mov.valor_total)) : "—"}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-xs px-2 py-1 rounded uppercase tracking-wide font-bold ${tipoInfo.color}`}
                            >
                              {tipoInfo.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-muted-foreground text-xs">
                            {mov.obs || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </TabsContent>
        <TabsContent value="cadastro" className="flex-1 min-h-0 mt-0 outline-none">
          <InsumosCadastro />
        </TabsContent>
      </Tabs>

      <ModalApropriacao
        isOpen={modalApropriacao}
        onClose={() => setModalApropriacao(false)}
        onSuccess={handleApropriacaoSuccess}
      />
    </div>
  );
}
