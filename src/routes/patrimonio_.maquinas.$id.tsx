import { Link, createFileRoute } from "@tanstack/react-router";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import type { Maquina } from "@/types";
import { formatCurrency, parseDataLocal } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Gauge, TrendingDown, Plus, History } from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { RegistrarKmDialog } from "@/components/patrimonio/RegistrarKmDialog";
import { useState } from "react";
import { Button } from "@/components/ui/button";

interface HistoricoKm {
  id: string;
  km_registrado: number;
  data_registro: string;
  obs: string | null;
}

export const Route = createFileRoute("/patrimonio_/maquinas/$id")({
  component: MaquinaDetailPage,
});

function MaquinaDetailPage() {
  const { id } = Route.useParams();
  const [isKmDialogOpen, setIsKmDialogOpen] = useState(false);

  const {
    data: maquina,
    isLoading,
    mutate: mutateMaquina,
  } = useSWR<Maquina>(id ? `/patrimonio/maquinas/${id}` : null, (url: string) =>
    apiFetch<Maquina>(url),
  );

  const { data: historico, mutate: mutateHistorico } = useSWR<HistoricoKm[]>(
    id ? `/patrimonio/maquinas/${id}/historico` : null,
    (url: string) => apiFetch<HistoricoKm[]>(url),
  );

  const currencyFmt = (v: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!maquina) {
    return <div className="p-8 text-center text-muted-foreground">Máquina não encontrada.</div>;
  }

  const valueLost = maquina.valor_inicial - maquina.valor_atual;
  const depPerc = maquina.valor_inicial > 0 ? (valueLost / maquina.valor_inicial) * 100 : 0;

  // KM chart data
  const kmChartData = (historico || [])
    .sort((a, b) => parseDataLocal(a.data_registro).getTime() - parseDataLocal(b.data_registro).getTime())
    .map((h) => ({
      data: parseDataLocal(h.data_registro).toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "short",
      }),
      km: h.km_registrado,
    }));

  // Valor estimado ao longo do tempo (depreciação baseada no km de cada registro)
  const valorChartData = (historico || [])
    .sort((a, b) => parseDataLocal(a.data_registro).getTime() - parseDataLocal(b.data_registro).getTime())
    .map((h) => {
      const depFactor =
        maquina.depreciacao_intervalo_km > 0
          ? Math.pow(
              1 - maquina.depreciacao_percentual / 100,
              h.km_registrado / maquina.depreciacao_intervalo_km,
            )
          : 1;
      return {
        data: parseDataLocal(h.data_registro).toLocaleDateString("pt-BR", {
          day: "2-digit",
          month: "short",
        }),
        valor: Math.round(maquina.valor_inicial * depFactor),
      };
    });

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link to="/patrimonio" className="p-2 rounded-lg hover:bg-muted transition-colors">
          <ArrowLeft className="w-5 h-5 text-muted-foreground" />
        </Link>
        <div>
          <h1 className="text-2xl font-semibold text-foreground">{maquina.nome}</h1>
          <p className="text-sm text-muted-foreground font-mono">{maquina.tipo}</p>
        </div>
        <div className="ml-auto">
          <Button
            onClick={() => setIsKmDialogOpen(true)}
            className="gap-2 uppercase font-bold text-xs h-9 bg-agro-blue hover:bg-agro-blue/90"
          >
            <Plus className="w-4 h-4" /> Registrar KM
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <span className="text-xs uppercase tracking-wide text-muted-foreground font-semibold block mb-1">
              Valor Inicial
            </span>
            <div className="text-lg font-mono font-medium">
              {formatCurrency(maquina.valor_inicial)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs uppercase tracking-wide text-muted-foreground font-semibold block mb-1">
              Valor Atual
            </span>
            <div className="text-lg font-mono font-medium text-agro-green">
              {formatCurrency(maquina.valor_atual)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs uppercase tracking-wide text-muted-foreground font-semibold block mb-1">
              KM Atual
            </span>
            <div className="text-lg font-mono font-medium flex items-center gap-2">
              <Gauge className="w-4 h-4 text-muted-foreground" />
              {maquina.km_atual.toLocaleString("pt-BR")} km
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs uppercase tracking-wide text-muted-foreground font-semibold block mb-1">
              Depreciação
            </span>
            <div className="text-lg font-mono font-medium text-destructive flex items-center gap-2">
              <TrendingDown className="w-4 h-4" />-{depPerc.toFixed(1)}%
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* KM ao longo do tempo */}
        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-foreground uppercase tracking-wide mb-4">
              Quilometragem ao Longo do Tempo
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={kmChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2DDD6" />
                  <XAxis dataKey="data" tick={{ fontSize: 11, fill: "#78716C" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#78716C" }} />
                  <Tooltip
                    formatter={(value: unknown) => [
                      value !== undefined ? `${Number(value).toLocaleString("pt-BR")} km` : "0 km",
                      "KM",
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="km"
                    stroke="#2C5F8A"
                    fill="#2C5F8A"
                    fillOpacity={0.15}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Valor estimado ao longo do tempo */}
        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-foreground uppercase tracking-wide mb-4">
              Valor Estimado ao Longo do Tempo
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={valorChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2DDD6" />
                  <XAxis dataKey="data" tick={{ fontSize: 11, fill: "#78716C" }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#78716C" }}
                    tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [
                      value !== undefined ? currencyFmt(Number(value)) : currencyFmt(0),
                      "Valor",
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="valor"
                    stroke="#3D7A4F"
                    fill="#3D7A4F"
                    fillOpacity={0.15}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Histórico KM Table */}
      <Card>
        <CardContent className="p-6">
          <h3 className="text-sm font-semibold text-foreground uppercase tracking-wide mb-4">
            Histórico de Quilometragem
          </h3>
          <div className="overflow-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase tracking-wide text-muted-foreground bg-muted">
                <tr>
                  <th className="py-3 px-4 font-semibold">Data</th>
                  <th className="py-3 px-4 font-semibold text-right">KM Registrado</th>
                  <th className="py-3 px-4 font-semibold">Observação</th>
                </tr>
              </thead>
              <tbody>
                {(historico || [])
                  .sort(
                    (a, b) =>
                      parseDataLocal(b.data_registro).getTime() - parseDataLocal(a.data_registro).getTime(),
                  )
                  .map((h) => (
                    <tr
                      key={h.id}
                      className="border-b border-border hover:bg-muted/30 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-muted-foreground">
                        {parseDataLocal(h.data_registro).toLocaleDateString("pt-BR")}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-medium text-foreground">
                        {h.km_registrado.toLocaleString("pt-BR")} km
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">{h.obs || "—"}</td>
                    </tr>
                  ))}
                {(!historico || historico.length === 0) && (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-muted-foreground">
                      Nenhum registro de quilometragem.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <RegistrarKmDialog
        isOpen={isKmDialogOpen}
        onClose={() => setIsKmDialogOpen(false)}
        maquinaId={id}
        onSuccess={() => {
          mutateMaquina();
          mutateHistorico();
        }}
      />
    </div>
  );
}
