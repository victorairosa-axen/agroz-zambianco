import { useState, useEffect, useRef, useCallback } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import useSWR from "swr";
import { abaDaBusca, abaValida } from "@/components/layout/abaNaUrl";
import { useReducedMotion } from "motion/react";
import { apiFetch } from "@/lib/api";
import { useAppStore, isAllFazendas } from "@/lib/store";
import { FiltrosFazenda, type FiltroState } from "@/components/shared/FiltrosFazenda";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Boxes,
  CircleCheck,
  Flame,
  PackageCheck,
  Plus,
  ReceiptText,
  ShoppingCart,
  Sprout,
  TrendingUp,
} from "lucide-react";
import { ModalApropriacao } from "@/components/estoque/ModalApropriacao";
import { InsumosCadastro } from "@/components/estoque/InsumosCadastro";
import { usePainelCompras, type FiltroPainel } from "@/components/estoque/compras/comum";
import { ComprasLoja } from "@/components/estoque/compras/ComprasLoja";
import { EstoqueAgricola } from "@/components/estoque/compras/EstoqueAgricola";
import { NotasManuais } from "@/components/estoque/compras/NotasManuais";
import { TODOS_PRODUTORES } from "@/lib/producao/produtores";
import type { Talhao } from "@/types";
import { formatCurrency, formatDataBR } from "@/lib/utils";
import {
  BarraSelecao,
  EsqueletoTabela,
  KpiCartao,
  Legenda,
  MedidorFaixa,
  RankingBarras,
  Selo,
  Superficie,
  type ItemRanking,
  type Tom,
} from "@/visual";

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

const TIPO_LABELS: Record<string, { label: string; tom: Tom }> = {
  entrada: { label: "Entrada", tom: "ok" },
  saida: { label: "Saída", tom: "neutro" },
  apropriacao: { label: "Apropriação", tom: "accent" },
};

/** Mesma regra de antes: estouro vem do servidor; acima de 80% do orçado é alerta. */
function percentConsumido(item: EstoqueItem): number {
  return item.qtd_orcada > 0 ? (item.qtd_consumida / item.qtd_orcada) * 100 : 0;
}

type Situacao = "estouro" | "alerta" | "normal";

function situacaoItem(item: EstoqueItem): Situacao {
  if (item.alerta_estouro) return "estouro";
  return percentConsumido(item) > 80 ? "alerta" : "normal";
}

const SITUACAO: Record<Situacao, { texto: string; tom: Tom; cor: string }> = {
  estouro: { texto: "Estourou", tom: "error", cor: "var(--error)" },
  alerta: { texto: "Em alerta", tom: "warn", cor: "var(--warn)" },
  normal: { texto: "Normal", tom: "ok", cor: "var(--accent)" },
};

type Visao = "todos" | "alerta" | "estouro";

const fmtPct = (v: number) => `${Math.round(v).toLocaleString("pt-BR")}%`;

const TH = "py-2.5 px-4 font-semibold";

export const Route = createFileRoute("/estoque")({
  validateSearch: abaDaBusca,
  component: EstoquePage,
});

const ABAS = ["estoque", "apropriados", "cadastro", "agricola", "loja", "notas"] as const;

/** Abas feitas com as compras da CAPAL: têm filtro e números próprios. */
const DAS_COMPRAS: Record<string, { titulo: string; apoio: string }> = {
  agricola: {
    titulo: "Estoque agrícola",
    apoio: "Semente, adubo e defensivo: comprado, usado e saldo por produtor",
  },
  loja: { titulo: "Compras da loja", apoio: "Quanto se gasta por mês em cada categoria" },
  notas: { titulo: "Notas manuais", apoio: "Compras feitas fora da CAPAL ou em outra unidade" },
};

function AbaDasCompras({ aba }: { aba: string }) {
  const [filtro, setFiltro] = useState<FiltroPainel>({ produtor: TODOS_PRODUTORES, safra: "" });
  const painel = usePainelCompras(aba === "agricola" ? filtro : { ...filtro, safra: "" });
  const Tela = aba === "agricola" ? EstoqueAgricola : aba === "loja" ? ComprasLoja : NotasManuais;
  return <Tela painel={painel} filtro={filtro} aoFiltrar={setFiltro} />;
}

function EstoquePage() {
  const { activeFazendaId } = useAppStore();
  const reduzir = useReducedMotion();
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
  const navigate = useNavigate({ from: Route.fullPath });
  const aba = abaValida(Route.useSearch().aba, ABAS, "estoque");
  const dasCompras = DAS_COMPRAS[aba];
  const setAba = (v: string) => void navigate({ search: { aba: v }, replace: true });
  const [visao, setVisao] = useState<Visao>("todos");
  const listaRef = useRef<HTMLDivElement | null>(null);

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

  // Contagens só de exibição, sobre a lista que já chegou (nenhuma chamada nova).
  const itens = estoque ?? [];
  const contagem = {
    todos: itens.length,
    alerta: itens.filter((i) => situacaoItem(i) === "alerta").length,
    estouro: itens.filter((i) => situacaoItem(i) === "estouro").length,
    normal: itens.filter((i) => situacaoItem(i) === "normal").length,
  };
  const visiveis = visao === "todos" ? itens : itens.filter((i) => situacaoItem(i) === visao);

  const ranking: ItemRanking[] = itens
    .map((item, idx) => ({ item, idx, pct: percentConsumido(item) }))
    .filter((r) => r.item.qtd_orcada > 0)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 8)
    .map(({ item, idx, pct }) => ({
      id: String(idx),
      rotulo: item.insumo,
      apoio: `${resolveTalhaoName(item).name} · ${formatQty(item.qtd_consumida, item.unidade)} de ${formatQty(item.qtd_orcada, item.unidade)}`,
      valor: pct,
      cor: pct > 100 ? "var(--error)" : SITUACAO[situacaoItem(item)].cor,
      marcadores: [{ valor: 100, rotulo: "Orçado", cor: "var(--ink)" }],
    }));
  const maximoRanking = Math.min(200, Math.max(100, ...ranking.map((r) => r.valor)));

  const verEstouros = () => {
    setAba("estoque");
    setVisao("estouro");
    requestAnimationFrame(() =>
      listaRef.current?.scrollIntoView({ behavior: reduzir ? "auto" : "smooth", block: "start" }),
    );
  };

  const temAlertas = Array.isArray(alertas) && alertas.length > 0;

  return (
    <div className="space-y-5 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display texto-subtitulo font-bold tracking-tight text-ink">
            {dasCompras?.titulo ?? "Controle de insumos"}
          </h2>
          <p className="texto-pequeno text-ink-3">
            {dasCompras?.apoio ?? "Orçado, consumido e saldo por talhão"}
          </p>
        </div>
        {dasCompras ? null : (
          <Button onClick={() => setModalApropriacao(true)} className="gap-2">
            <Plus className="w-4 h-4" aria-hidden /> Apropriar insumo
          </Button>
        )}
      </div>

      {dasCompras ? null : <FiltrosFazenda filtros={filtros} onChange={handleFiltroChange} />}

      {/* Faixa de aviso: leva direto aos itens que estouraram */}
      {temAlertas && !dasCompras && (
        <button
          type="button"
          onClick={verEstouros}
          className="flex w-full items-center gap-3 rounded-2xl border border-[color-mix(in_oklab,var(--warn)_35%,transparent)] bg-warn-soft px-4 py-3 text-left transition-[filter,transform] hover:brightness-[.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warn active:scale-[.995] motion-reduce:transition-none motion-reduce:active:scale-100"
        >
          <span className="sup__icone bg-surface text-warn" aria-hidden>
            <AlertTriangle className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block texto-pequeno font-bold text-ink">
              Atenção: estouro de orçamento de insumos
            </span>
            <span className="block texto-mini text-ink-2">
              {alertas.length} insumo(s) registraram consumo superior ao valor inicialmente orçado.
              Reveja o planejamento.
            </span>
          </span>
          <span className="hidden shrink-0 items-center gap-1 texto-mini font-semibold text-ink-2 sm:inline-flex">
            Ver os itens <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </span>
        </button>
      )}

      {activeFazendaId && !dasCompras ? (
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
          <KpiCartao
            rotulo="Itens"
            valor={contagem.todos}
            formato="inteiro"
            icone={Boxes}
            apoio={<span className="hidden sm:inline">talhão × insumo</span>}
            carregando={estoqueLoading}
            indice={0}
          />
          <KpiCartao
            rotulo="Alerta"
            valor={contagem.alerta}
            formato="inteiro"
            icone={TrendingUp}
            apoio={<span className="hidden sm:inline">acima de 80% do orçado</span>}
            carregando={estoqueLoading}
            indice={1}
          />
          <KpiCartao
            rotulo="Estouro"
            valor={contagem.estouro}
            formato="inteiro"
            icone={Flame}
            apoio={<span className="hidden sm:inline">consumo acima do orçado</span>}
            carregando={estoqueLoading}
            indice={2}
          />
          {/* 4º bloco só no celular (grade de 2): mesma lista, itens sem alerta nem estouro */}
          <div className="contents lg:hidden">
            <KpiCartao
              rotulo="Normal"
              valor={contagem.normal}
              formato="inteiro"
              icone={CircleCheck}
              apoio={<span className="hidden sm:inline">até 80% do orçado</span>}
              carregando={estoqueLoading}
              indice={3}
            />
          </div>
        </div>
      ) : null}

      <Tabs value={aba} onValueChange={setAba}>
        <TabsList className="mb-1 w-full justify-start overflow-x-auto sm:w-fit max-lg:hidden">
          <TabsTrigger value="estoque">
            <PackageCheck className="w-4 h-4" aria-hidden /> Estoque
          </TabsTrigger>
          <TabsTrigger value="apropriados">
            <ArrowRightLeft className="w-4 h-4" aria-hidden /> Insumos apropriados
          </TabsTrigger>
          <TabsTrigger value="cadastro">
            <Plus className="w-4 h-4" aria-hidden /> Cadastro de insumos
          </TabsTrigger>
          <TabsTrigger value="agricola">
            <Sprout className="w-4 h-4" aria-hidden /> Estoque agrícola
          </TabsTrigger>
          <TabsTrigger value="loja">
            <ShoppingCart className="w-4 h-4" aria-hidden /> Compras da loja
          </TabsTrigger>
          <TabsTrigger value="notas">
            <ReceiptText className="w-4 h-4" aria-hidden /> Notas manuais
          </TabsTrigger>
        </TabsList>

        {/* ABA: ESTOQUE */}
        <TabsContent value="estoque" className="space-y-4 outline-none">
          {!activeFazendaId ? (
            <div className="sup sup--estatico vazio texto-corpo text-ink-3">
              Selecione uma fazenda
            </div>
          ) : estoqueLoading ? (
            <EsqueletoTabela linhas={5} colunas={6} rotulo="Carregando o estoque" />
          ) : itens.length === 0 ? (
            <div className="sup sup--estatico vazio">
              <span className="vazio__icone" aria-hidden>
                <PackageCheck className="h-5 w-5" />
              </span>
              <p className="texto-corpo font-medium text-ink-2">
                Nenhum insumo no estoque. Valide uma nota fiscal para adicionar itens.
              </p>
            </div>
          ) : (
            <>
              {ranking.length > 0 ? (
                <Superficie
                  titulo="Orçado × consumido"
                  subtitulo="Os itens que mais consumiram do orçado. O traço escuro marca o orçado."
                  icone={<TrendingUp className="h-4 w-4" />}
                  acoes={
                    <div className="hidden md:block">
                      <Legenda
                        itens={[
                          { rotulo: "Normal", cor: "var(--accent)" },
                          { rotulo: "Em alerta", cor: "var(--warn)" },
                          { rotulo: "Acima do orçado", cor: "var(--error)" },
                        ]}
                      />
                    </div>
                  }
                  estatico
                >
                  <RankingBarras
                    itens={ranking}
                    rotulo="Consumo sobre o orçado, por item"
                    formatar={fmtPct}
                    maximo={maximoRanking}
                  />
                </Superficie>
              ) : null}

              <div ref={listaRef} className="scroll-mt-4">
                <Superficie
                  titulo="Itens do estoque"
                  subtitulo={`${visiveis.length} de ${itens.length} itens`}
                  icone={<PackageCheck className="h-4 w-4" />}
                  estatico
                  className="overflow-hidden"
                >
                  <div className="mb-3 overflow-x-auto">
                    <BarraSelecao<Visao>
                      tamanho="sm"
                      rotulo="Mostrar itens"
                      ativa={visao}
                      aoTrocar={setVisao}
                      opcoes={[
                        { id: "todos", rotulo: `Todos · ${contagem.todos}` },
                        { id: "alerta", rotulo: `Em alerta · ${contagem.alerta}` },
                        { id: "estouro", rotulo: `Estouraram · ${contagem.estouro}` },
                      ]}
                    />
                  </div>
                  {visiveis.length === 0 ? (
                    <div className="vazio texto-corpo text-ink-3">
                      Nenhum item nesta situação com os filtros atuais.
                    </div>
                  ) : (
                    <div className="rolagem-x -mx-4 -mb-3.5 max-h-[70vh] overflow-auto">
                      <table className="w-full min-w-[860px] texto-pequeno text-left">
                        <thead className="sticky top-0 z-[1] bg-surface-sunk texto-micro uppercase tracking-[.06em] text-ink-3">
                          <tr>
                            <th className={TH}>Talhão</th>
                            <th className={TH}>Insumo</th>
                            <th className={`${TH} w-[34%]`}>Orçado × consumido</th>
                            <th className={`${TH} text-right`}>Estoque atual</th>
                            <th className={`${TH} text-center`}>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visiveis.map((item, idx) => {
                            const pct = percentConsumido(item);
                            const talhaoInfo = resolveTalhaoName(item);
                            const sit = SITUACAO[situacaoItem(item)];
                            return (
                              <tr
                                key={idx}
                                className="tab-linha border-t border-[var(--sup-linha)]"
                              >
                                <td
                                  className={`py-3 px-4 font-medium ${talhaoInfo.isMuted ? "text-ink-3 italic" : "text-ink"}`}
                                >
                                  {talhaoInfo.name}
                                </td>
                                <td className="py-3 px-4 text-ink">{item.insumo}</td>
                                <td className="py-3 px-4">
                                  {item.qtd_orcada > 0 ? (
                                    <div className="space-y-1.5">
                                      <MedidorFaixa
                                        segmentos={[
                                          {
                                            chave: "consumido",
                                            rotulo: "Consumido",
                                            valor: pct,
                                            cor: sit.cor,
                                          },
                                        ]}
                                        {...(pct <= 100
                                          ? {
                                              marcador: {
                                                valor: 100,
                                                cor: "var(--ink)",
                                                rotulo: "Orçado",
                                              },
                                            }
                                          : {})}
                                        rotulo={`Consumido ${formatQty(item.qtd_consumida, item.unidade)} de ${formatQty(item.qtd_orcada, item.unidade)} orçados (${fmtPct(pct)})`}
                                      />
                                      <div className="flex items-baseline justify-between gap-2 texto-micro text-ink-3">
                                        <span className="tabular">
                                          {formatQty(item.qtd_consumida, item.unidade)} de{" "}
                                          {formatQty(item.qtd_orcada, item.unidade)}
                                        </span>
                                        <span
                                          className={`tabular font-semibold ${pct > 100 ? "text-error-strong" : "text-ink-2"}`}
                                        >
                                          {fmtPct(pct)}
                                        </span>
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="texto-mini text-ink-3">
                                      Sem orçamento · {formatQty(item.qtd_consumida, item.unidade)}{" "}
                                      consumido
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-right font-display tabular font-semibold text-ink">
                                  {formatQty(item.qtd_estoque, item.unidade)}
                                </td>
                                <td className="py-3 px-4 text-center">
                                  <Selo tom={sit.tom}>{sit.texto}</Selo>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Superficie>
              </div>
            </>
          )}
        </TabsContent>

        {/* ABA: INSUMOS APROPRIADOS */}
        <TabsContent value="apropriados" className="outline-none">
          {!activeFazendaId ? (
            <div className="sup sup--estatico vazio texto-corpo text-ink-3">
              Selecione uma fazenda
            </div>
          ) : movLoading ? (
            <EsqueletoTabela linhas={5} colunas={7} rotulo="Carregando as apropriações" />
          ) : !movimentacoes || movimentacoes.length === 0 ? (
            <div className="sup sup--estatico vazio">
              <span className="vazio__icone" aria-hidden>
                <ArrowRightLeft className="h-5 w-5" />
              </span>
              <p className="texto-corpo font-medium text-ink-2">
                Nenhuma apropriação registrada. Use "Apropriar insumo" para registrar o uso em um
                talhão.
              </p>
            </div>
          ) : (
            <div className="sup sup--estatico overflow-hidden">
              <div className="rolagem-x max-h-[70vh] overflow-auto">
                <table className="w-full min-w-[760px] texto-pequeno text-left">
                  <thead className="sticky top-0 z-[1] bg-surface-sunk texto-micro uppercase tracking-[.06em] text-ink-3">
                    <tr>
                      <th className={TH}>Data</th>
                      <th className={TH}>Insumo</th>
                      <th className={TH}>Talhão destino</th>
                      <th className={`${TH} text-right`}>Quantidade</th>
                      <th className={`${TH} text-right`}>Vlr. total</th>
                      <th className={TH}>Tipo</th>
                      <th className={TH}>Obs.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movimentacoes.map((mov) => {
                      const tipoInfo = TIPO_LABELS[mov.tipo] || {
                        label: mov.tipo,
                        tom: "neutro" as Tom,
                      };
                      const talhaoNome = mov.talhao_id
                        ? talhaoNameMap.get(mov.talhao_id) || mov.talhao_id.slice(0, 8)
                        : "— Geral";

                      return (
                        <tr key={mov.id} className="tab-linha border-t border-[var(--sup-linha)]">
                          <td className="py-3 px-4 tabular texto-mini text-ink-3">
                            {formatDataBR(mov.data_movimentacao)}
                          </td>
                          <td className="py-3 px-4 font-medium text-ink">{mov.insumo}</td>
                          <td className="py-3 px-4 text-ink-2">{talhaoNome}</td>
                          <td className="py-3 px-4 text-right tabular">
                            {Number(mov.quantidade).toLocaleString("pt-BR", {
                              maximumFractionDigits: 2,
                            })}{" "}
                            {mov.unidade}
                          </td>
                          <td className="py-3 px-4 text-right font-display tabular font-semibold text-ink">
                            {mov.valor_total ? formatCurrency(Number(mov.valor_total)) : "—"}
                          </td>
                          <td className="py-3 px-4">
                            <Selo tom={tipoInfo.tom}>{tipoInfo.label}</Selo>
                          </td>
                          <td className="py-3 px-4 texto-mini text-ink-3">{mov.obs || "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </TabsContent>
        <TabsContent value="cadastro" className="outline-none">
          <InsumosCadastro />
        </TabsContent>

        {/* ABAS DAS COMPRAS: uma só tela montada, para o filtro valer ao trocar de aba */}
        {dasCompras ? (
          <div role="tabpanel" aria-label={dasCompras.titulo} className="outline-none md:mt-4">
            <AbaDasCompras aba={aba} />
          </div>
        ) : null}
      </Tabs>

      <ModalApropriacao
        isOpen={modalApropriacao}
        onClose={() => setModalApropriacao(false)}
        onSuccess={handleApropriacaoSuccess}
      />
    </div>
  );
}
