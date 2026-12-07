import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import useSWR from "swr";
import { CalendarClock, CircleDollarSign, Download, Wallet } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { KpiCartao } from "@/visual";

export const Route = createFileRoute("/dashboard")({ component: DashboardPage });

interface Resumo {
  periodo: { inicio: string; fim: string };
  movimentacao: {
    recebido: number;
    pago: number;
    quantidade_entradas: number;
    quantidade_saidas: number;
  };
  titulos_vencer_30_dias: {
    pagar: number;
    receber: number;
    quantidade_pagar: number;
    quantidade_receber: number;
  };
  custo_por_safra: {
    codigo: string;
    cultura: string | null;
    status: string;
    custo: number;
    glebas: number;
  }[];
  custo_por_gleba: { safra: string; codigo: string; imovel: string; custo: number }[];
  vencimentos_aplicacoes: { data: string; valor: number }[];
}

const dinheiro = (n: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  }).format(n || 0);
const dataBr = (s: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(
    new Date(`${s.slice(0, 10)}T00:00:00Z`),
  );

export function DashboardPage() {
  const hoje = new Date().toISOString().slice(0, 10);
  const [inicio, setInicio] = useState(`${hoje.slice(0, 7)}-01`);
  const [fim, setFim] = useState(hoje);
  const { data, error, isLoading, mutate } = useSWR<Resumo>(
    `/dashboard/resumo-real?inicio=${inicio}&fim=${fim}`,
    apiFetch,
  );
  const k = data?.titulos_vencer_30_dias;

  return (
    <div className="space-y-5 pb-12" aria-busy={isLoading}>
      <Card className="flex flex-wrap items-end gap-3 p-4">
        <div className="mr-auto">
          <p className="texto-micro font-bold uppercase tracking-wider text-ink-3">Dados reais</p>
          <h1 className="font-display text-xl font-bold text-ink">Resumo financeiro e produção</h1>
        </div>
        <label className="flex flex-col gap-1 texto-mini text-ink-3">
          De
          <input
            aria-label="Data inicial"
            type="date"
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
            className="rounded-md border border-border bg-surface px-2 py-1.5 text-ink"
          />
        </label>
        <label className="flex flex-col gap-1 texto-mini text-ink-3">
          Até
          <input
            aria-label="Data final"
            type="date"
            value={fim}
            onChange={(e) => setFim(e.target.value)}
            className="rounded-md border border-border bg-surface px-2 py-1.5 text-ink"
          />
        </label>
      </Card>
      {error ? (
        <div role="alert" className="sup p-4 text-sm text-error">
          Não foi possível carregar o resumo.{" "}
          <button className="underline" onClick={() => void mutate()}>
            Tentar novamente
          </button>
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCartao
          rotulo="Pago no período"
          valor={data?.movimentacao.pago ?? 0}
          formato="moeda"
          icone={Wallet}
          apoio={`${data?.movimentacao.quantidade_saidas ?? 0} débitos no extrato`}
          carregando={isLoading}
          indice={0}
        />
        <KpiCartao
          rotulo="Recebido no período"
          valor={data?.movimentacao.recebido ?? 0}
          formato="moeda"
          icone={Download}
          apoio={`${data?.movimentacao.quantidade_entradas ?? 0} créditos no extrato`}
          carregando={isLoading}
          indice={1}
        />
        <KpiCartao
          rotulo="A pagar · próximos 30 dias"
          valor={k?.pagar ?? 0}
          formato="moeda"
          icone={CalendarClock}
          apoio={`${k?.quantidade_pagar ?? 0} títulos em aberto`}
          carregando={isLoading}
          indice={2}
        />
        <KpiCartao
          rotulo="A receber · próximos 30 dias"
          valor={k?.receber ?? 0}
          formato="moeda"
          icone={CircleDollarSign}
          apoio={`${k?.quantidade_receber ?? 0} títulos em aberto`}
          carregando={isLoading}
          indice={3}
        />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="overflow-hidden p-5">
          <h2 className="font-display font-bold text-ink">Custo por safra</h2>
          <p className="mb-3 texto-mini text-ink-3">
            Soma do custo registrado nas aplicações das glebas.
          </p>
          <div className="overflow-auto">
            <table className="w-full text-left texto-pequeno">
              <thead>
                <tr className="border-b border-border text-ink-3">
                  <th className="py-2">Safra</th>
                  <th>Cultura</th>
                  <th>Glebas</th>
                  <th className="text-right">Custo</th>
                </tr>
              </thead>
              <tbody>
                {data?.custo_por_safra.map((s) => (
                  <tr key={s.codigo} className="border-b border-border/60">
                    <td className="py-2 font-semibold">{s.codigo}</td>
                    <td>{s.cultura ?? "—"}</td>
                    <td>{s.glebas}</td>
                    <td className="text-right tabular-nums">{dinheiro(s.custo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!isLoading && !data?.custo_por_safra.length ? (
              <p className="py-4 texto-pequeno text-ink-3">Sem aplicações cadastradas.</p>
            ) : null}
          </div>
        </Card>
        <Card className="overflow-hidden p-5">
          <h2 className="font-display font-bold text-ink">Vencimentos das aplicações</h2>
          <p className="mb-3 texto-mini text-ink-3">
            Aplicações planejadas ou aplicadas, agrupadas por vencimento futuro.
          </p>
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-left texto-pequeno">
              <thead>
                <tr className="border-b border-border text-ink-3">
                  <th className="py-2">Vencimento</th>
                  <th className="text-right">Valor previsto</th>
                </tr>
              </thead>
              <tbody>
                {data?.vencimentos_aplicacoes.map((v) => (
                  <tr key={v.data} className="border-b border-border/60">
                    <td className="py-2">{dataBr(v.data)}</td>
                    <td className="text-right tabular-nums">{dinheiro(v.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!isLoading && !data?.vencimentos_aplicacoes.length ? (
              <p className="py-4 texto-pequeno text-ink-3">Sem vencimentos futuros registrados.</p>
            ) : null}
          </div>
        </Card>
      </div>
      <Card className="overflow-hidden p-5">
        <h2 className="font-display font-bold text-ink">Custo por gleba</h2>
        <p className="mb-3 texto-mini text-ink-3">
          Aplicações vinculadas à safra e gleba; ordenado pelo maior custo.
        </p>
        <div className="max-h-80 overflow-auto">
          <table className="w-full text-left texto-pequeno">
            <thead>
              <tr className="border-b border-border text-ink-3">
                <th className="py-2">Safra</th>
                <th>Gleba</th>
                <th>Imóvel</th>
                <th className="text-right">Custo</th>
              </tr>
            </thead>
            <tbody>
              {data?.custo_por_gleba.map((g) => (
                <tr
                  key={`${g.safra}-${g.codigo}-${g.imovel}`}
                  className="border-b border-border/60"
                >
                  <td className="py-2">{g.safra}</td>
                  <td>{g.codigo}</td>
                  <td>{g.imovel}</td>
                  <td className="text-right tabular-nums">{dinheiro(g.custo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!isLoading && !data?.custo_por_gleba.length ? (
            <p className="py-4 texto-pequeno text-ink-3">Sem custos de aplicação registrados.</p>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
