// Produção › Grãos CAPAL: saldo de grãos, vendas futuras e entregas (romaneios)
// na cooperativa, com o cruzamento das entregas com a Coleta da safra.

import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { CruzamentoRomaneio } from "@/lib/capal/consulta";
import { CamposBrutos, Erro, Selo, SubAbas, Vazio, num, td, th } from "./ui";
import { dataBr, fmt } from "./formato";

interface Posicao {
  id: string;
  matricula: string;
  data_referencia: string;
  numero: string | null;
  produto: string | null;
  safra: string | null;
  quantidade: number | null;
  unidade: string | null;
  valor: number | null;
  dados: Record<string, unknown>;
}
interface Romaneio extends Posicao {
  cruzamento: CruzamentoRomaneio;
  peso_coleta: number | null;
  diferenca_kg: number | null;
}
interface RespRomaneios {
  janela: { inicio: string; fim: string } | null;
  linhas: Romaneio[];
  so_na_coleta: number;
}

type Sub = "graos" | "vendas" | "entregas";
const SUBS: [Sub, string][] = [
  ["graos", "Saldo de grãos"],
  ["vendas", "Vendas futuras"],
  ["entregas", "Entregas (romaneios)"],
];
const SACA_KG = 60;
const emKg = (p: Posicao) => !p.unidade || /^kg|quilo/i.test(p.unidade);

/** Umidade do romaneio, quando a CAPAL informar (nome do campo a confirmar no teste de fumaça). */
function umidade(dados: Record<string, unknown>): string {
  const par = Object.entries(dados).find(([k]) => /umid/i.test(k));
  return par && par[1] != null ? String(par[1]) : "—";
}

const SELO_CRUZAMENTO: Record<CruzamentoRomaneio, { classe: string; rotulo: string }> = {
  encontrado: { classe: "text-agro-green bg-agro-green/10", rotulo: "✓ Na Coleta" },
  so_capal: { classe: "text-agro-amber bg-agro-amber/10", rotulo: "⚠ Só na CAPAL" },
  peso_difere: { classe: "text-destructive bg-destructive/10", rotulo: "Peso difere" },
};

export function ProducaoCapal({ safraId }: { safraId: string | undefined }) {
  const [sub, setSub] = useState<Sub>("graos");
  return (
    <div className="rounded-xl border border-border bg-card">
      <SubAbas abas={SUBS} atual={sub} aoTrocar={setSub} />
      {sub === "graos" && <SaldoGraos />}
      {sub === "vendas" && <VendasFuturas />}
      {sub === "entregas" &&
        (safraId ? (
          <Entregas safraId={safraId} />
        ) : (
          <Vazio>Escolha uma safra no seletor acima.</Vazio>
        ))}
      <p className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
        Dados da coleta diária na CAPAL. Matrículas e acesso em{" "}
        <Link to="/ajustes" className="text-agro-green underline">
          Ajustes › Contas CAPAL
        </Link>
        ; situação das coletas em Financeiro › CAPAL.
      </p>
    </div>
  );
}

function SaldoGraos() {
  const { data, error, isLoading } = useSWR<{ linhas: Posicao[] }>(
    "/capal/posicoes?tipo=saldo_graos",
    apiFetch,
  );
  const porProduto = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of data?.linhas ?? [])
      if (emKg(p))
        m.set(p.produto ?? "—", (m.get(p.produto ?? "—") ?? 0) + Number(p.quantidade ?? 0));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [data]);
  if (error) return <Erro erro={error} />;
  if (isLoading || !data) return <Vazio>Carregando…</Vazio>;
  if (!data.linhas.length) return <Vazio>Ainda sem posição de saldo de grãos.</Vazio>;
  const maior = Math.max(...porProduto.map(([, v]) => v), 1);
  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[1fr_300px]">
      <div className="rolagem-x overflow-auto rounded-lg border border-border">
        <table className="w-full min-w-[680px]">
          <thead className="bg-muted text-left">
            <tr>
              <th className={th}>Produto</th>
              <th className={th}>Safra</th>
              <th className={th}>Matrícula</th>
              <th className={cn(th, "text-right")}>Quantidade</th>
              <th className={cn(th, "text-right")}>Sacas (60 kg)</th>
              <th className={th}>Posição de</th>
            </tr>
          </thead>
          <tbody>
            {data.linhas.map((p) => (
              <tr key={p.id} className="border-b border-border align-top hover:bg-muted/30">
                <td className={td}>
                  <div className="font-semibold">{p.produto ?? "—"}</div>
                  {!p.produto && <CamposBrutos dados={p.dados} />}
                </td>
                <td className={cn(td, "font-mono")}>{p.safra ?? "—"}</td>
                <td className={cn(td, "font-mono")}>{p.matricula}</td>
                <td className={cn(td, num)}>
                  {fmt(p.quantidade, 0)} {p.unidade ?? "kg"}
                </td>
                <td className={cn(td, num)}>
                  {emKg(p) && p.quantidade != null ? fmt(Number(p.quantidade) / SACA_KG, 1) : "—"}
                </td>
                <td className={cn(td, "font-mono")}>{dataBr(p.data_referencia)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <aside className="h-fit rounded-lg border border-border p-3">
        <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide">Por produto (sacas)</h3>
        {porProduto.map(([produto, kg]) => (
          <div key={produto} className="mb-2">
            <div className="flex justify-between text-[11px]">
              <span>{produto}</span>
              <b className="font-mono">{fmt(kg / SACA_KG, 0)}</b>
            </div>
            <div className="h-2 rounded bg-muted">
              <div
                className="h-2 rounded bg-agro-green"
                style={{ width: `${(kg / maior) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </aside>
    </div>
  );
}

function VendasFuturas() {
  const { data, error, isLoading } = useSWR<{ linhas: Posicao[] }>(
    "/capal/posicoes?tipo=vendas_futuras",
    apiFetch,
  );
  if (error) return <Erro erro={error} />;
  if (isLoading || !data) return <Vazio>Carregando…</Vazio>;
  if (!data.linhas.length) return <Vazio>Sem vendas futuras na última posição.</Vazio>;
  return (
    <div className="rolagem-x overflow-auto">
      <table className="w-full min-w-[860px]">
        <thead className="bg-muted text-left">
          <tr>
            <th className={th}>Saldo de</th>
            <th className={th}>Produto</th>
            <th className={th}>Cultura</th>
            <th className={th}>Matrícula</th>
            <th className={cn(th, "text-right")}>Venda futura</th>
            <th className={cn(th, "text-right")}>Fixado</th>
            <th className={cn(th, "text-right")}>Disponível</th>
            <th className={cn(th, "text-right")}>Saldo total</th>
          </tr>
        </thead>
        <tbody>
          {data.linhas.map((p) => (
            <tr key={p.id} className="border-b border-border align-top hover:bg-muted/30">
              <td className={td}>{ROTULO_LISTA_VENDAS[String(p.dados["_lista"])] ?? "—"}</td>
              <td className={td}>
                <div className="font-semibold">{p.produto ?? "—"}</div>
                {p.numero && (
                  <div className="font-mono text-[11px] text-muted-foreground">cód. {p.numero}</div>
                )}
              </td>
              <td className={td}>{textoDe(p.dados["descrCultura"])}</td>
              <td className={cn(td, "font-mono")}>{p.matricula}</td>
              <td className={cn(td, num)}>{fmt(numeroDe(p.dados["qtVendaFutura"]), 0)}</td>
              <td className={cn(td, num)}>{fmt(numeroDe(p.dados["qtFixado"]), 0)}</td>
              <td className={cn(td, num)}>{fmt(numeroDe(p.dados["qtDisponivel"]), 0)}</td>
              <td className={cn(td, num, "font-semibold")}>{fmt(p.quantidade, 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-4 py-2 text-[11px] text-muted-foreground">
        Posição de {dataBr(data.linhas[0]?.data_referencia)}, por produto, como a CAPAL informa (a
        unidade não vem na consulta).
      </p>
    </div>
  );
}

const ROTULO_LISTA_VENDAS: Record<string, string> = {
  venda_futura: "Venda futura",
  producao: "Produção",
};
const textoDe = (v: unknown) => (v == null || v === "" ? "—" : String(v));
const numeroDe = (v: unknown) => (typeof v === "number" ? v : null);

function Entregas({ safraId }: { safraId: string }) {
  const { data, error, isLoading } = useSWR<RespRomaneios>(
    `/capal/romaneios?safra_id=${encodeURIComponent(safraId)}`,
    apiFetch,
  );
  if (error) return <Erro erro={error} />;
  if (isLoading || !data) return <Vazio>Carregando…</Vazio>;
  if (!data.janela) return <Vazio>A safra não tem datas nem Coleta para definir o período.</Vazio>;
  const cont = (c: CruzamentoRomaneio) => data.linhas.filter((l) => l.cruzamento === c).length;
  return (
    <>
      {!data.linhas.length ? (
        <Vazio>
          Nenhum romaneio da CAPAL entre {dataBr(data.janela.inicio)} e {dataBr(data.janela.fim)}.
        </Vazio>
      ) : (
        <div className="rolagem-x overflow-auto">
          <table className="w-full min-w-[820px]">
            <thead className="bg-muted text-left">
              <tr>
                <th className={th}>Data</th>
                <th className={th}>Número</th>
                <th className={th}>Produto</th>
                <th className={cn(th, "text-right")}>Peso líquido</th>
                <th className={cn(th, "text-right")}>Umidade</th>
                <th className={th}>Matrícula</th>
                <th className={th}>Na Coleta</th>
              </tr>
            </thead>
            <tbody>
              {data.linhas.map((r) => {
                const s = SELO_CRUZAMENTO[r.cruzamento];
                return (
                  <tr key={r.id} className="border-b border-border hover:bg-muted/30">
                    <td className={cn(td, "font-mono")}>{dataBr(r.data_referencia)}</td>
                    <td className={cn(td, "font-mono")}>{r.numero ?? "—"}</td>
                    <td className={td}>{r.produto ?? "—"}</td>
                    <td className={cn(td, num)}>{fmt(r.quantidade, 0)}</td>
                    <td className={cn(td, num)}>{umidade(r.dados)}</td>
                    <td className={cn(td, "font-mono")}>{r.matricula}</td>
                    <td className={td}>
                      <Selo
                        classe={s.classe}
                        titulo={
                          r.diferenca_kg != null
                            ? `Coleta: ${fmt(r.peso_coleta, 0)} kg · diferença ${fmt(r.diferenca_kg, 0)} kg`
                            : undefined
                        }
                      >
                        {s.rotulo}
                      </Selo>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap gap-4 border-t border-border px-4 py-3 text-[12px]">
        <span>
          Período da safra: <b className="font-mono">{dataBr(data.janela.inicio)}</b> a{" "}
          <b className="font-mono">{dataBr(data.janela.fim)}</b>
        </span>
        <span>✓ {cont("encontrado")} encontrados</span>
        <span className="text-agro-amber">⚠ {cont("so_capal")} só na CAPAL</span>
        <span className="text-destructive">{cont("peso_difere")} com peso diferente</span>
        <span className="text-muted-foreground">{data.so_na_coleta} romaneios só na Coleta</span>
      </div>
    </>
  );
}
