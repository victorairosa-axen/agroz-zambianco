import { Link, createFileRoute } from "@tanstack/react-router";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import type { Maquina } from "@/types";
import { formatCurrency, parseDataLocal } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Gauge, TrendingDown, Plus, History, Wallet, Banknote } from "lucide-react";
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
import {
  Esqueleto,
  EsqueletoCartoes,
  KpiCartao,
  LinhaDoTempo,
  Selo,
  type MarcoLinhaDoTempo,
} from "@/visual";

interface HistoricoKm {
  id: string;
  km_registrado: number;
  data_registro: string;
  obs: string | null;
}

export const Route = createFileRoute("/patrimonio_/maquinas/$id")({
  component: MaquinaDetailPage,
});

/** Linha do tempo anima só os marcos mais recentes; o resto fica numa lista simples. */
const MARCOS_ANIMADOS = 30;

const EIXO = { fontSize: 11, fill: "var(--ink-3)" };
const GRADE = "rgba(28,25,23,.08)";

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
      <div className="space-y-5 pb-12" aria-busy="true">
        <Esqueleto altura={36} largura={280} raio={10} />
        <EsqueletoCartoes quantos={4} rotulo="Carregando a máquina" />
        <Esqueleto altura={260} raio={16} />
      </div>
    );
  }

  if (!maquina) {
    return (
      <div className="vazio">
        <p className="texto-corpo text-ink-3">Máquina não encontrada.</p>
      </div>
    );
  }

  const valueLost = maquina.valor_inicial - maquina.valor_atual;
  const depPerc = maquina.valor_inicial > 0 ? (valueLost / maquina.valor_inicial) * 100 : 0;

  const ordenado = [...(historico || [])].sort(
    (a, b) => parseDataLocal(a.data_registro).getTime() - parseDataLocal(b.data_registro).getTime(),
  );

  // KM chart data
  const kmChartData = ordenado.map((h) => ({
    data: parseDataLocal(h.data_registro).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "short",
    }),
    km: h.km_registrado,
  }));

  // Valor estimado ao longo do tempo (depreciação baseada no km de cada registro)
  const valorChartData = ordenado.map((h) => {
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

  // Histórico do mais recente para o mais antigo, com a diferença para a leitura anterior.
  const recentes = [...ordenado].reverse();
  const marcos: MarcoLinhaDoTempo[] = recentes.slice(0, MARCOS_ANIMADOS).map((h, i) => {
    const anterior = recentes[i + 1];
    const diff = anterior ? h.km_registrado - anterior.km_registrado : null;
    return {
      id: h.id,
      titulo: parseDataLocal(h.data_registro).toLocaleDateString("pt-BR"),
      estado: i === 0 ? "atual" : "feito",
      selo:
        diff != null
          ? { texto: `${diff >= 0 ? "+" : ""}${diff.toLocaleString("pt-BR")} km`, tom: "neutro" }
          : undefined,
      conteudo: (
        <div className="rounded-xl border border-[var(--sup-linha)] bg-surface px-3 py-2">
          <p className="font-display texto-grande font-semibold tabular text-ink">
            {h.km_registrado.toLocaleString("pt-BR")} km
          </p>
          <p className="texto-mini text-ink-3">{h.obs || "—"}</p>
        </div>
      ),
    };
  });
  const antigos = recentes.slice(MARCOS_ANIMADOS);

  return (
    <div className="space-y-5 pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/patrimonio"
          search={{ aba: "maquinas" }}
          className="inline-grid h-9 w-9 place-items-center rounded-xl text-ink-3 transition-colors hover:bg-[rgba(26,23,19,.06)] hover:text-ink"
          aria-label="Voltar para Máquinas"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="font-display texto-subtitulo font-bold tracking-tight text-ink truncate">
            {maquina.nome}
          </h1>
          <div className="mt-0.5">
            <Selo tom="neutro">{maquina.tipo}</Selo>
          </div>
        </div>
        <div className="ml-auto">
          <Button onClick={() => setIsKmDialogOpen(true)} className="gap-2 h-9">
            <Plus className="w-4 h-4" /> Registrar KM
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCartao
          rotulo="Valor inicial"
          valor={maquina.valor_inicial}
          formato="moeda"
          icone={Banknote}
          indice={0}
        />
        <KpiCartao
          rotulo="Valor atual"
          valor={maquina.valor_atual}
          formato="moeda"
          icone={Wallet}
          serie={valorChartData.map((v) => v.valor)}
          indice={1}
        />
        <KpiCartao
          rotulo="KM atual"
          valor={`${maquina.km_atual.toLocaleString("pt-BR")} km`}
          icone={Gauge}
          serie={kmChartData.map((k) => k.km)}
          indice={2}
        />
        <KpiCartao
          rotulo="Depreciação"
          valor={`-${depPerc.toFixed(1)}%`}
          icone={TrendingDown}
          apoio={`${formatCurrency(valueLost)} desde a compra`}
          indice={3}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* KM ao longo do tempo */}
        <Card>
          <CardContent className="p-5">
            <h3 className="font-display texto-medio font-bold text-ink mb-3">
              Quilometragem ao longo do tempo
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={kmChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRADE} vertical={false} />
                  <XAxis dataKey="data" tick={EIXO} axisLine={false} tickLine={false} />
                  <YAxis tick={EIXO} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value: unknown) => [
                      value !== undefined ? `${Number(value).toLocaleString("pt-BR")} km` : "0 km",
                      "KM",
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="km"
                    stroke="var(--ink-2)"
                    fill="var(--ink-3)"
                    fillOpacity={0.1}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Valor estimado ao longo do tempo */}
        <Card>
          <CardContent className="p-5">
            <h3 className="font-display texto-medio font-bold text-ink mb-3">
              Valor estimado ao longo do tempo
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={valorChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRADE} vertical={false} />
                  <XAxis dataKey="data" tick={EIXO} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={EIXO}
                    axisLine={false}
                    tickLine={false}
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
                    stroke="var(--accent)"
                    fill="var(--accent)"
                    fillOpacity={0.15}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Histórico de KM em linha do tempo */}
      <Card>
        <CardContent className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <span className="sup__icone bg-accent-soft text-accent-ink" aria-hidden>
              <History className="w-4 h-4" />
            </span>
            <h3 className="font-display texto-medio font-bold text-ink">
              Histórico de quilometragem
            </h3>
            {recentes.length > 0 ? (
              <span className="ml-auto texto-mini text-ink-3">{recentes.length} registro(s)</span>
            ) : null}
          </div>
          {marcos.length > 0 ? (
            <div className="max-w-2xl">
              <LinhaDoTempo marcos={marcos} rotulo="Histórico de quilometragem" />
            </div>
          ) : (
            <div className="vazio">
              <p className="texto-pequeno text-ink-3">Nenhum registro de quilometragem.</p>
            </div>
          )}
          {antigos.length > 0 ? (
            <details className="mt-4 max-w-2xl">
              <summary className="cursor-pointer texto-pequeno font-semibold text-accent-ink">
                Registros mais antigos ({antigos.length})
              </summary>
              <ul className="mt-2 divide-y divide-[var(--sup-linha)]">
                {antigos.map((h) => (
                  <li key={h.id} className="flex items-center gap-3 py-2 texto-pequeno">
                    <span className="tabular text-ink-3 w-24">
                      {parseDataLocal(h.data_registro).toLocaleDateString("pt-BR")}
                    </span>
                    <span className="tabular font-semibold text-ink">
                      {h.km_registrado.toLocaleString("pt-BR")} km
                    </span>
                    <span className="truncate text-ink-3">{h.obs || "—"}</span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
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
