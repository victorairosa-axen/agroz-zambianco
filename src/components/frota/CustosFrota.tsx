import { useState } from "react";
import useSWR from "swr";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "@/lib/api";
import { useEffectiveFazendaId } from "@/lib/store";
import { formatCurrency } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Resumo } from "./RegistrosFrota";

type Relatorio = {
  total: number;
  custo_medio_mensal: number;
  por_categoria: { categoria: string; valor: number }[];
  evolucao_mensal: ({ mes: string; total: number } & Record<string, number | string>)[];
  por_maquina: {
    maquina_id: string; nome: string; tipo: string; combustivel: number; manutencao: number; pecas: number;
    oleo_lubrificante: number; outros: number; total: number; litros: number; km_rodados: number;
    horas_trabalhadas: number; km_por_litro: number | null; litros_por_hora: number | null;
    custo_por_km: number | null; custo_por_hora: number | null;
  }[];
  diesel: { litros: number; valor: number; preco_medio: number };
};

const CATS: Record<string, string> = {
  combustivel: "Combustível",
  manutencao: "Mão de obra / manutenção",
  pecas: "Peças",
  oleo_lubrificante: "Óleos e lubrificantes",
  outros: "Outros",
};
const CORES: Record<string, string> = {
  combustivel: "var(--chart-1)",
  manutencao: "var(--chart-2)",
  pecas: "var(--chart-3)",
  oleo_lubrificante: "var(--chart-4)",
  outros: "var(--chart-5)",
};
const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const sel = "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
const num = (v: number | null, d = 2) => (v == null ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: d }));

export function CustosFrota() {
  const fazendaId = useEffectiveFazendaId();
  const anoAtual = new Date().getFullYear();
  const [ano, setAno] = useState(String(anoAtual));
  const [mes, setMes] = useState("");
  const [tipo, setTipo] = useState("");
  const [maquinaId, setMaquinaId] = useState("");
  const [categoria, setCategoria] = useState("");
  const { data: maquinas } = useSWR<{ id: string; nome: string; fazenda_id: string }[]>("/patrimonio/maquinas", apiFetch);

  const qs = new URLSearchParams();
  if (ano) qs.set("ano", ano);
  if (mes) qs.set("mes", mes);
  if (fazendaId) qs.set("fazenda_id", fazendaId);
  if (tipo) qs.set("tipo", tipo);
  if (maquinaId) qs.set("maquina_id", maquinaId);
  if (categoria) qs.set("categoria", categoria);
  const { data: r } = useSWR<Relatorio>(`/frota/relatorio?${qs}`, apiFetch);

  const evol = (r?.evolucao_mensal ?? []).map((e) => ({ ...e, rotulo: `${MESES[Number(e.mes.slice(5)) - 1]}/${e.mes.slice(2, 4)}` }));
  let acumulado = 0;
  const evolAcum = evol.map((e) => ({ ...e, acumulado: (acumulado += Number(e.total)) }));

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Custos de frota e máquinas</h3>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="space-y-1"><Label className="text-[10px] uppercase font-bold text-muted-foreground">Ano</Label>
          <select className={sel} value={ano} onChange={(e) => setAno(e.target.value)}>
            <option value="">Todos</option>
            {Array.from({ length: 6 }, (_, i) => anoAtual - i).map((a) => <option key={a}>{a}</option>)}
          </select></div>
        <div className="space-y-1"><Label className="text-[10px] uppercase font-bold text-muted-foreground">Mês</Label>
          <select className={sel} value={mes} onChange={(e) => setMes(e.target.value)} disabled={!ano}>
            <option value="">Todos</option>
            {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select></div>
        <div className="space-y-1"><Label className="text-[10px] uppercase font-bold text-muted-foreground">Tipo</Label>
          <select className={sel} value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos</option><option value="veiculo">Veículos</option><option value="maquina">Máquinas</option>
          </select></div>
        <div className="space-y-1"><Label className="text-[10px] uppercase font-bold text-muted-foreground">Máquina/veículo</Label>
          <select className={sel} value={maquinaId} onChange={(e) => setMaquinaId(e.target.value)}>
            <option value="">Todas</option>
            {(maquinas ?? []).filter((m) => !fazendaId || m.fazenda_id === fazendaId).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select></div>
        <div className="space-y-1"><Label className="text-[10px] uppercase font-bold text-muted-foreground">Categoria</Label>
          <select className={sel} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Todas</option>
            {Object.entries(CATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Resumo rot={mes ? "Total do mês" : "Total do período"} val={formatCurrency(r?.total ?? 0)} />
        <Resumo rot="Custo médio mensal" val={formatCurrency(r?.custo_medio_mensal ?? 0)} />
        <Resumo rot="Diesel comprado" val={`${num(r?.diesel.litros ?? 0, 0)} L`} />
        <Resumo rot="Preço médio diesel" val={r?.diesel.preco_medio ? `${formatCurrency(r.diesel.preco_medio)}/L` : "—"} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-sm uppercase">{maquinaId ? "Custo por período e acumulado" : "Evolução mensal"}</CardTitle></CardHeader>
          <CardContent className="h-72">
            {evol.length === 0 ? <p className="text-sm text-muted-foreground">Sem despesas no período.</p> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={evolAcum}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="rotulo" fontSize={11} />
                  <YAxis fontSize={11} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v: number) => formatCurrency(v)} />
                  <Legend />
                  {Object.keys(CATS).map((k) => <Bar key={k} dataKey={k} name={CATS[k] ?? k} stackId="a" fill={CORES[k] ?? "var(--chart-1)"} />)}
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm uppercase">Por categoria</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {(r?.por_categoria ?? []).length === 0 && <p className="text-sm text-muted-foreground">—</p>}
            {(r?.por_categoria ?? []).sort((a, b) => b.valor - a.valor).map((c) => (
              <div key={c.categoria} className="flex justify-between text-sm"><span>{CATS[c.categoria] ?? c.categoria}</span><span className="font-semibold">{formatCurrency(c.valor)}</span></div>
            ))}
            {maquinaId && evolAcum.length > 0 && (
              <div className="pt-3 border-t border-border flex justify-between text-sm"><span>Acumulado</span><span className="font-bold">{formatCurrency(evolAcum[evolAcum.length - 1]!.acumulado)}</span></div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm uppercase">Por máquina / veículo</CardTitle></CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader><TableRow>
              <TableHead>Máquina</TableHead><TableHead className="text-right">Combustível</TableHead><TableHead className="text-right">Manutenção</TableHead><TableHead className="text-right">Peças</TableHead><TableHead className="text-right">Óleos</TableHead><TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Litros</TableHead><TableHead className="text-right">KM</TableHead><TableHead className="text-right">Horas</TableHead><TableHead className="text-right">KM/L</TableHead><TableHead className="text-right">L/h</TableHead><TableHead className="text-right">R$/KM</TableHead><TableHead className="text-right">R$/h</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {(r?.por_maquina ?? []).length === 0 ? (
                <TableRow><TableCell colSpan={13} className="text-center py-6 text-muted-foreground text-sm">Sem custos lançados.</TableCell></TableRow>
              ) : r!.por_maquina.map((m) => (
                <TableRow key={m.maquina_id} className="cursor-pointer" onClick={() => setMaquinaId(m.maquina_id)}>
                  <TableCell className="font-medium">{m.nome}<span className="block text-xs text-muted-foreground">{m.tipo}</span></TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(m.combustivel)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(m.manutencao)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(m.pecas)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(m.oleo_lubrificante)}</TableCell>
                  <TableCell className="text-right tabular-nums font-semibold">{formatCurrency(m.total)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(m.litros, 0)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(m.km_rodados, 0)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(m.horas_trabalhadas, 1)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(m.km_por_litro)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(m.litros_por_hora)}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.custo_por_km == null ? "—" : formatCurrency(m.custo_por_km)}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.custo_por_hora == null ? "—" : formatCurrency(m.custo_por_hora)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">Abastecimentos em tanque próprio entram no custo da máquina, mas não somam de novo no total geral (o diesel já foi contado na compra). KM e horas consideram as leituras dentro do período.</p>
    </div>
  );
}
