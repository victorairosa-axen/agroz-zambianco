import { useState } from "react";
import useSWR from "swr";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch } from "@/lib/api";
import { useEffectiveFazendaId } from "@/lib/store";
import { formatCurrency } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CalendarRange, Droplets, Fuel, Wallet } from "lucide-react";
import { Donut, RankingBarras, type ItemRanking } from "@/visual";
import { Resumo } from "./RegistrosFrota";
import { ROTULO_CAMPO, SELECT_CLASSE } from "./estilos";
import { FiltroPeriodo } from "@/components/shared/FiltroPeriodo";
import { estadoInicial } from "@/components/shared/periodo";

type Relatorio = {
  total: number;
  custo_medio_mensal: number;
  por_categoria: { categoria: string; valor: number }[];
  evolucao_mensal: ({ mes: string; total: number } & Record<string, number | string>)[];
  por_maquina: {
    maquina_id: string;
    nome: string;
    tipo: string;
    combustivel: number;
    manutencao: number;
    pecas: number;
    oleo_lubrificante: number;
    documentos?: number;
    outros: number;
    total: number;
    litros: number;
    km_rodados: number;
    horas_trabalhadas: number;
    km_por_litro: number | null;
    litros_por_hora: number | null;
    custo_por_km: number | null;
    custo_por_hora: number | null;
  }[];
  diesel: { litros: number; valor: number; preco_medio: number };
};

const CATS: Record<string, string> = {
  combustivel: "Combustível",
  manutencao: "Mão de obra / manutenção",
  pecas: "Peças",
  oleo_lubrificante: "Óleos e lubrificantes",
  documentos: "IPVA, seguro e taxas",
  outros: "Outros",
};
// Verde é a única cor de destaque: as categorias vão do verde forte ao cinza.
const CORES: Record<string, string> = {
  combustivel: "var(--heat-4)",
  manutencao: "var(--heat-3)",
  pecas: "var(--heat-2)",
  oleo_lubrificante: "var(--heat-1)",
  documentos: "var(--ink-3)",
  outros: "var(--ink-4)",
};
const PALETA = Object.values(CORES);
/** Cor da categoria; categoria fora da lista pega a cor pela posição (nunca tudo cinza). */
const corCategoria = (k: string, i: number) =>
  CORES[k] ?? PALETA[i % PALETA.length] ?? "var(--ink-4)";
const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const sel = SELECT_CLASSE;
const num = (v: number | null, d = 2) =>
  v == null ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: d });

export function CustosFrota() {
  const fazendaId = useEffectiveFazendaId();
  const anoAtual = new Date().getFullYear();
  // filtro de data único: Ano (padrão, como antes), Mês ou Tudo (o antigo "Todos").
  // O servidor continua recebendo só `ano` e `mes`.
  const [filtroData, setFiltroData] = useState(() => estadoInicial("ano"));
  const ano =
    filtroData.modo === "tudo"
      ? ""
      : String(filtroData.modo === "mes" ? filtroData.mes.ano : filtroData.ano);
  const mes = filtroData.modo === "mes" ? String(filtroData.mes.mes) : "";
  const [tipo, setTipo] = useState("");
  const [maquinaId, setMaquinaId] = useState("");
  const [categoria, setCategoria] = useState("");
  const { data: maquinas } = useSWR<{ id: string; nome: string; fazenda_id: string }[]>(
    "/patrimonio/maquinas",
    apiFetch,
  );

  const qs = new URLSearchParams();
  if (ano) qs.set("ano", ano);
  if (mes) qs.set("mes", mes);
  if (fazendaId) qs.set("fazenda_id", fazendaId);
  if (tipo) qs.set("tipo", tipo);
  if (maquinaId) qs.set("maquina_id", maquinaId);
  if (categoria) qs.set("categoria", categoria);
  const { data: r } = useSWR<Relatorio>(`/frota/relatorio?${qs}`, apiFetch);

  const evol = (r?.evolucao_mensal ?? []).map((e) => ({
    ...e,
    rotulo: `${MESES[Number(e.mes.slice(5)) - 1]}/${e.mes.slice(2, 4)}`,
  }));
  const categorias = [...(r?.por_categoria ?? [])].sort((a, b) => b.valor - a.valor);
  const totalCategorias = categorias.reduce((t, c) => t + c.valor, 0);
  const ranking: ItemRanking[] = [...(r?.por_maquina ?? [])]
    .sort((a, b) => b.total - a.total)
    .slice(0, 10)
    .map((m) => ({
      id: m.maquina_id,
      rotulo: m.nome,
      valor: m.total,
      apoio: `${m.tipo}${m.custo_por_hora != null ? ` · ${formatCurrency(m.custo_por_hora)}/h` : m.custo_por_km != null ? ` · ${formatCurrency(m.custo_por_km)}/km` : ""}`,
    }));
  let acumulado = 0;
  const evolAcum = evol.map((e) => ({ ...e, acumulado: (acumulado += Number(e.total)) }));

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-display texto-grande font-bold text-ink">Custos de frota e máquinas</h3>
        <p className="texto-mini text-ink-3">
          Combustível, manutenção, peças, óleos, IPVA e seguro por período e por máquina
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="col-span-2 min-w-0 space-y-1">
          <span className={`block ${ROTULO_CAMPO}`}>Período</span>
          <FiltroPeriodo
            modos={["mes", "ano", "tudo"]}
            valor={filtroData}
            aoMudar={setFiltroData}
            limitesMes={{ min: { ano: anoAtual - 5, mes: 1 }, max: { ano: anoAtual, mes: 12 } }}
            limitesAno={{ min: anoAtual - 5, max: anoAtual }}
          />
        </div>
        <div className="space-y-1">
          <Label className={ROTULO_CAMPO}>Tipo</Label>
          <select className={sel} value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos</option>
            <option value="veiculo">Veículos</option>
            <option value="maquina">Máquinas</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label className={ROTULO_CAMPO}>Máquina/veículo</Label>
          <select className={sel} value={maquinaId} onChange={(e) => setMaquinaId(e.target.value)}>
            <option value="">Todas</option>
            {(maquinas ?? [])
              .filter((m) => !fazendaId || m.fazenda_id === fazendaId)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label className={ROTULO_CAMPO}>Categoria</Label>
          <select className={sel} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Todas</option>
            {Object.entries(CATS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Resumo
          rot={mes ? "Total do mês" : "Total do período"}
          val={formatCurrency(r?.total ?? 0)}
          icone={Wallet}
          indice={0}
        />
        <Resumo
          rot="Custo médio mensal"
          val={formatCurrency(r?.custo_medio_mensal ?? 0)}
          icone={CalendarRange}
          indice={1}
        />
        <Resumo
          rot="Diesel comprado"
          val={`${num(r?.diesel.litros ?? 0, 0)} L`}
          icone={Droplets}
          indice={2}
        />
        <Resumo
          rot="Preço médio diesel"
          val={r?.diesel.preco_medio ? `${formatCurrency(r.diesel.preco_medio)}/L` : "—"}
          icone={Fuel}
          indice={3}
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="texto-medio">
              {maquinaId ? "Custo por período e acumulado" : "Evolução mensal"}
            </CardTitle>
          </CardHeader>
          <CardContent className="h-72 p-4 pt-0">
            {evol.length === 0 ? (
              <p className="texto-pequeno text-ink-3">Sem despesas no período.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={evolAcum}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(28,25,23,.08)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="rotulo"
                    fontSize={11}
                    tick={{ fill: "var(--ink-3)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    fontSize={11}
                    tick={{ fill: "var(--ink-3)" }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(v: number) => formatCurrency(v)}
                    cursor={{ fill: "rgba(61,122,79,.06)" }}
                  />
                  <Legend
                    iconType="circle"
                    wrapperStyle={{ fontSize: 12 }}
                    formatter={(v: string) => <span style={{ color: "var(--ink-2)" }}>{v}</span>}
                  />
                  {Object.keys(CATS).map((k) => (
                    <Bar
                      key={k}
                      dataKey={k}
                      name={CATS[k] ?? k}
                      stackId="a"
                      fill={CORES[k] ?? "var(--accent)"}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4 pb-2">
            <CardTitle className="texto-medio">Por categoria</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 p-4 pt-0">
            {categorias.length === 0 && <p className="texto-pequeno text-ink-3">—</p>}
            {categorias.length > 0 && (
              <div className="flex justify-center py-1">
                <Donut
                  segmentos={categorias.map((c, i) => ({
                    rotulo: CATS[c.categoria] ?? c.categoria,
                    valor: c.valor,
                    cor: corCategoria(c.categoria, i),
                  }))}
                  rotulo="Custos por categoria"
                  tamanho={148}
                  espessura={18}
                  centro={
                    <span className="block text-center leading-tight">
                      <span className="block texto-micro font-semibold uppercase tracking-[.06em] text-ink-3">
                        Total
                      </span>
                      <span className="font-display texto-pequeno font-bold tabular text-ink">
                        {formatCurrency(totalCategorias)}
                      </span>
                    </span>
                  }
                />
              </div>
            )}
            {categorias.map((c, i) => (
              <div
                key={c.categoria}
                className="flex items-center justify-between gap-2 texto-pequeno"
              >
                <span className="inline-flex min-w-0 items-center gap-2 text-ink-2">
                  <span
                    className="legenda__marca shrink-0"
                    style={{ background: corCategoria(c.categoria, i) }}
                    aria-hidden
                  />
                  <span className="truncate">{CATS[c.categoria] ?? c.categoria}</span>
                </span>
                <span className="font-semibold tabular text-ink">
                  {formatCurrency(c.valor)}
                  {totalCategorias > 0 ? (
                    <span className="ml-1.5 texto-micro font-medium text-ink-3">
                      {Math.round((c.valor / totalCategorias) * 100)}%
                    </span>
                  ) : null}
                </span>
              </div>
            ))}
            {maquinaId && evolAcum.length > 0 && (
              <div className="pt-3 border-t border-[var(--sup-linha)] flex justify-between texto-pequeno">
                <span className="text-ink-2">Acumulado</span>
                <span className="font-bold tabular text-ink">
                  {formatCurrency(evolAcum[evolAcum.length - 1]!.acumulado)}
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {ranking.length > 0 && (
        <Card>
          <CardHeader className="p-4 pb-2">
            <CardTitle className="texto-medio">Máquinas que mais custaram</CardTitle>
            <p className="texto-mini text-ink-3">
              As 10 maiores no período. Clique para filtrar pela máquina.
            </p>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <RankingBarras
              itens={ranking}
              rotulo="Custo total por máquina"
              formatar={formatCurrency}
              aoClicar={(it) => setMaquinaId(it.id)}
              selecionado={maquinaId || null}
              dicaClique={(it) => `Filtrar por ${it.rotulo}`}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="p-4 pb-2">
          <CardTitle className="texto-medio">Por máquina / veículo</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Máquina</TableHead>
                <TableHead className="text-right">Combustível</TableHead>
                <TableHead className="text-right">Manutenção</TableHead>
                <TableHead className="text-right">Peças</TableHead>
                <TableHead className="text-right">Óleos</TableHead>
                <TableHead className="text-right">IPVA/seguro</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Litros</TableHead>
                <TableHead className="text-right">KM</TableHead>
                <TableHead className="text-right">Horas</TableHead>
                <TableHead className="text-right">KM/L</TableHead>
                <TableHead className="text-right">L/h</TableHead>
                <TableHead className="text-right">R$/KM</TableHead>
                <TableHead className="text-right">R$/h</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(r?.por_maquina ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={14} className="text-center py-6 text-ink-3 texto-pequeno">
                    Sem custos lançados.
                  </TableCell>
                </TableRow>
              ) : (
                r!.por_maquina.map((m) => (
                  <TableRow
                    key={m.maquina_id}
                    className="cursor-pointer"
                    data-state={maquinaId === m.maquina_id ? "selected" : undefined}
                    onClick={() => setMaquinaId(m.maquina_id)}
                  >
                    <TableCell className="font-medium text-ink">
                      {m.nome}
                      <span className="block texto-mini text-ink-3">{m.tipo}</span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(m.combustivel)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(m.manutencao)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(m.pecas)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(m.oleo_lubrificante)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(m.documentos ?? 0)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-semibold">
                      {formatCurrency(m.total)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{num(m.litros, 0)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {num(m.km_rodados, 0)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {num(m.horas_trabalhadas, 1)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{num(m.km_por_litro)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {num(m.litros_por_hora)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {m.custo_por_km == null ? "—" : formatCurrency(m.custo_por_km)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {m.custo_por_hora == null ? "—" : formatCurrency(m.custo_por_hora)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <p className="texto-mini text-ink-3">
        Abastecimentos em tanque próprio entram no custo da máquina, mas não somam de novo no total
        geral (o diesel já foi contado na compra). IPVA, seguro e taxas entram pela data do
        lançamento. KM e horas consideram as leituras dentro do período.
      </p>
    </div>
  );
}
