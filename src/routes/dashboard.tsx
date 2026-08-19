import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { useAppStore, useEffectiveFazendaId } from "@/lib/store";
import { formatCurrency } from "@/lib/utils";
import { FiltrosFazenda, type FiltroState } from "@/components/shared/FiltrosFazenda";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle, TrendingUp, Target, Activity, PieChart as PieChartIcon } from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  Tooltip,
  Legend,
} from "recharts";
import { FarmMapLazy } from "@/components/maps/FarmMapLazy";
import { ActivityFeed } from "@/components/dashboard/ActivityFeed";

export const Route = createFileRoute("/dashboard")({
  component: DashboardPage,
});

const currencyFmt = formatCurrency;

interface Indicadores {
  orcamento_inicial: number;
  valor_gasto: number;
  orcamento_livre: number;
  caixa_por_cultivo: { cultivo_id: string; cultivo_nome: string; livre: number }[];
}

interface Evolucao {
  mes: string;
  orcado: number;
  gasto: number;
}

interface CategoriaGasto {
  categoria: string;
  valor: number;
}

const CAIXA_COLORS = ["#3D7A4F", "#2C5F8A", "#C07B2A", "#B94040", "#78716C"];
const MESES_LABEL = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

function DashboardPage() {
  const { activeFazendaId } = useAppStore();
  const [filtros, setFiltros] = useState<FiltroState>({
    talhao_id: "",
    safra_id: "",
    cultivo_id: "",
    ano: new Date().getFullYear().toString(),
    meses: [],
    data_inicio: null,
    data_fim: null,
  });

  const handleFiltroChange = (key: keyof FiltroState, value: string | number | number[] | null) => {
    setFiltros((prev) => ({ ...prev, [key]: value }));
  };

  const effectiveFazendaId = useEffectiveFazendaId();

  const queryParams = new URLSearchParams();
  if (effectiveFazendaId) queryParams.append("fazenda_id", effectiveFazendaId);
  if (filtros.talhao_id) queryParams.append("talhao_id", filtros.talhao_id);
  if (filtros.safra_id) queryParams.append("safra_id", filtros.safra_id);
  if (filtros.cultivo_id) queryParams.append("cultivo_id", filtros.cultivo_id);

  const qs = queryParams.toString() ? `?${queryParams.toString()}` : "";

  const { data: indicators } = useSWR<Indicadores>(`/dashboard/indicadores${qs}`, apiFetch);
  const { data: evoData, isLoading: loadEvo } = useSWR<Evolucao[]>(
    `/dashboard/evolucao-orcamento${qs}`,
    apiFetch,
  );
  const { data: catData, isLoading: loadCat } = useSWR<CategoriaGasto[]>(
    `/dashboard/gastos-por-categoria${qs}`,
    apiFetch,
  );

  return (
    <div className="space-y-4 pb-12 animate-in fade-in duration-500">
      {/* Filters Section */}
      <FiltrosFazenda filtros={filtros} onChange={handleFiltroChange} />

      {/* KPI Row (Compact) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: "Orçamento Total",
            val: Number(indicators?.orcamento_inicial) || 0,
            icon: Target,
            color: "text-sidebar-primary",
          },
          {
            label: "Total Gasto",
            val: Number(indicators?.valor_gasto) || 0,
            icon: Activity,
            color: "text-destructive",
          },
          {
            label: "Crédito Disponível",
            val: Number(indicators?.orcamento_livre) || 0,
            icon: TrendingUp,
            color: "text-agro-green",
          },
          {
            label: "Nível de Alerta",
            val:
              indicators?.valor_gasto && indicators?.orcamento_inicial
                ? (
                    (Number(indicators.valor_gasto) / Number(indicators.orcamento_inicial)) *
                    100
                  ).toFixed(1) + "%"
                : "0%",
            icon: AlertCircle,
            color: "text-agro-amber",
          },
        ].map((kpi, i) => (
          <Card
            key={i}
            className="border-border/50 shadow-sm hover:shadow-md transition-shadow duration-300"
          >
            <CardContent className="p-4 flex items-center space-x-3">
              <div
                className={`w-10 h-10 rounded-xl bg-muted/50 flex items-center justify-center ${kpi.color} shrink-0`}
              >
                <kpi.icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70 truncate">
                  {kpi.label}
                </p>
                <h3 className="text-lg font-bold font-mono tracking-tighter truncate">
                  {typeof kpi.val === "number" && i < 3 ? currencyFmt(kpi.val) : kpi.val}
                </h3>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts Row: Line (2/3) + Pie (1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 border-border/50 shadow-sm flex flex-col">
          <CardContent className="p-6 flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-sidebar-primary" /> Evolução Orçamentária
              </h3>
            </div>
            <div className="flex-1 min-h-[300px]">
              {loadEvo ? (
                <Skeleton className="w-full h-full rounded-lg" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={evoData || []}
                    margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                  >
                    <XAxis
                      dataKey="mes"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 12, fill: "#78716C" }}
                      tickFormatter={(mes: number) => MESES_LABEL[(mes || 1) - 1] || `${mes}`}
                    />
                    <Tooltip
                      formatter={(value: unknown) => [
                        value !== undefined ? formatCurrency(Number(value)) : "R$ 0,00",
                        "Valor",
                      ]}
                      labelFormatter={(label: unknown) =>
                        `Mês: ${MESES_LABEL[Number(label) - 1] || String(label)}`
                      }
                      contentStyle={{ borderRadius: "8px", border: "1px solid #E2DDD6" }}
                    />
                    <Legend
                      iconType="circle"
                      wrapperStyle={{ fontSize: "11px", paddingTop: "10px" }}
                    />
                    <Line
                      name="Orçado"
                      type="monotone"
                      dataKey="orcado"
                      stroke="#2C5F8A"
                      strokeWidth={3}
                      dot={{ r: 4, fill: "#2C5F8A", strokeWidth: 2, stroke: "#fff" }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      name="Gasto"
                      type="monotone"
                      dataKey="gasto"
                      stroke="#B94040"
                      strokeWidth={3}
                      dot={{ r: 4, fill: "#B94040", strokeWidth: 2, stroke: "#fff" }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/50 shadow-sm flex flex-col">
          <CardContent className="p-6 flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold uppercase tracking-wider">Gastos por Categoria</h3>
            </div>
            <div className="flex-1 min-h-[300px]">
              {loadCat ? (
                <Skeleton className="w-full h-full" />
              ) : !catData || catData.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-muted-foreground text-xs italic">
                  <PieChartIcon className="w-12 h-12 mb-3 opacity-20" />
                  <span>Nenhum dado por categoria</span>
                </div>
              ) : (
                (() => {
                  const chartData = catData
                    .map((c) => ({ ...c, valor: Number(c.valor) }))
                    .filter((c) => c.valor > 0);

                  if (chartData.length === 0)
                    return (
                      <div className="h-full flex flex-col items-center justify-center text-muted-foreground text-xs italic">
                        <PieChartIcon className="w-12 h-12 mb-3 opacity-20" />
                        <span>Todas as categorias estão zeradas</span>
                      </div>
                    );

                  return (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={chartData}
                          dataKey="valor"
                          nameKey="categoria"
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={2}
                          stroke="none"
                        >
                          {chartData.map((_: unknown, index: number) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={CAIXA_COLORS[index % CAIXA_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value: unknown) => currencyFmt(Number(value || 0))} />
                        <Legend
                          layout="horizontal"
                          verticalAlign="bottom"
                          align="center"
                          iconType="circle"
                          wrapperStyle={{ fontSize: "10px", paddingTop: "16px" }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  );
                })()
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Table (1/3) + Map (2/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="border-border/50 shadow-sm flex flex-col h-full min-h-[450px]">
          <CardContent className="p-0 flex-1 overflow-auto">
            <ActivityFeed queryStr={qs} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 min-h-[450px] border-border/50 shadow-sm overflow-hidden flex flex-col">
          <CardContent className="p-0 flex-1 relative">
            <FarmMapLazy activeFazendaId={activeFazendaId} />
            <div className="absolute bottom-4 right-4 z-[1000] space-y-2 pointer-events-none">
              <div className="bg-background/95 backdrop-blur-md p-3 rounded-xl border border-border shadow-2xl space-y-2 pointer-events-auto">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground border-b pb-1 mb-2">
                  Legenda de Status
                </p>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-[#3D7A4F]" />
                  <span className="text-[11px] font-medium">Saudável</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-[#C07B2A]" />
                  <span className="text-[11px] font-medium">Atenção</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
