import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { useAppStore, useEffectiveFazendaId } from "@/lib/store";
import { FiltrosFazenda, type FiltroState } from "@/components/shared/FiltrosFazenda";
import { Card } from "@/components/ui/card";
import { Activity, Target, TrendingUp } from "lucide-react";
import { KpiCartao } from "@/visual";
import { FarmMapLazy } from "@/components/maps/FarmMapLazy";
import { ActivityFeed } from "@/components/dashboard/ActivityFeed";
import { EvolucaoOrcamento } from "@/components/dashboard/EvolucaoOrcamento";
import { GastosCategoria } from "@/components/dashboard/GastosCategoria";
import { KpiAlerta } from "@/components/dashboard/KpiAlerta";
import {
  acumular,
  nivelDeAlerta,
  normalizarEvolucao,
  variacaoDoGasto,
} from "@/components/dashboard/logica";

export const Route = createFileRoute("/dashboard")({
  component: DashboardPage,
});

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

/** Na troca de filtro os números rolam do valor antigo ao novo, em vez de piscar o esqueleto. */
const MANTER = { keepPreviousData: true } as const;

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

  const { data: indicators, isLoading: loadInd } = useSWR<Indicadores>(
    `/dashboard/indicadores${qs}`,
    apiFetch,
    MANTER,
  );
  const { data: evoData, isLoading: loadEvo } = useSWR<Evolucao[]>(
    `/dashboard/evolucao-orcamento${qs}`,
    apiFetch,
    MANTER,
  );
  const { data: catData, isLoading: loadCat } = useSWR<CategoriaGasto[]>(
    `/dashboard/gastos-por-categoria${qs}`,
    apiFetch,
    MANTER,
  );

  const evolucao = normalizarEvolucao(evoData);
  const orcado = Number(indicators?.orcamento_inicial) || 0;
  const gasto = Number(indicators?.valor_gasto) || 0;
  const livre = Number(indicators?.orcamento_livre) || 0;
  const alerta = nivelDeAlerta(gasto, orcado);
  const primeiraCarga = indicators === undefined && loadInd;
  const atualizando = (loadInd || loadEvo || loadCat) && !primeiraCarga;
  const pctLivre = orcado > 0 ? (livre / orcado) * 100 : null;

  return (
    <div className="space-y-4 pb-12" aria-busy={loadInd || loadEvo || loadCat}>
      <FiltrosFazenda filtros={filtros} onChange={handleFiltroChange} />

      {/* Indicadores: dígitos que rolam na troca de filtro, tendência mensal no rodapé */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCartao
          rotulo="Orçamento Total"
          valor={orcado}
          formato="moeda"
          icone={Target}
          apoio="orçado no período, acumulado por mês"
          serie={acumular(evolucao.map((m) => m.orcado))}
          carregando={primeiraCarga}
          indice={0}
        />
        <KpiCartao
          rotulo="Total Gasto"
          valor={gasto}
          formato="moeda"
          icone={Activity}
          delta={variacaoDoGasto(evolucao)}
          serie={evolucao.map((m) => m.gasto)}
          carregando={primeiraCarga}
          indice={1}
        />
        <KpiCartao
          rotulo="Crédito Disponível"
          valor={livre}
          formato="moeda"
          icone={TrendingUp}
          apoio={
            pctLivre === null
              ? "sem orçamento no filtro"
              : `${pctLivre.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% do orçamento livre`
          }
          serie={acumular(evolucao.map((m) => m.orcado - m.gasto))}
          carregando={primeiraCarga}
          indice={2}
        />
        <KpiAlerta percentual={alerta} carregando={primeiraCarga} indice={3} />
      </div>

      {/* Evolução (2/3) + categorias (1/3) */}
      <div
        className={`grid grid-cols-1 gap-4 transition-opacity duration-300 lg:grid-cols-3 ${
          atualizando ? "opacity-70" : ""
        }`}
      >
        <Card className="flex flex-col lg:col-span-2">
          <EvolucaoOrcamento dados={evolucao} carregando={loadEvo && evoData === undefined} />
        </Card>
        <Card className="flex flex-col">
          <GastosCategoria dados={catData} carregando={loadCat && catData === undefined} />
        </Card>
      </div>

      {/* Insumos (1/3) + mapa (2/3) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="flex h-full min-h-[450px] flex-col overflow-hidden">
          <div className="flex-1 overflow-auto">
            <ActivityFeed queryStr={qs} />
          </div>
        </Card>

        <Card className="relative flex min-h-[450px] flex-col overflow-hidden lg:col-span-2">
          <div className="relative flex-1">
            <FarmMapLazy activeFazendaId={activeFazendaId} />
            <div className="pointer-events-none absolute bottom-4 right-4 z-[1000]">
              <div className="pointer-events-auto space-y-1.5 rounded-xl border border-[var(--sup-borda)] bg-surface/90 px-3 py-2.5 shadow-[0_12px_30px_-12px_rgba(28,25,23,.35)] backdrop-blur-md">
                <p className="mb-1 border-b border-[var(--sup-linha)] pb-1 texto-micro font-bold uppercase tracking-[.06em] text-ink-3">
                  Legenda de Status
                </p>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-accent" aria-hidden />
                  <span className="texto-mini font-medium text-ink-2">Saudável</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-warn" aria-hidden />
                  <span className="texto-mini font-medium text-ink-2">Atenção</span>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
