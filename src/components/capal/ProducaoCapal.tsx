// Produção › Grãos CAPAL: saldo de grãos, vendas futuras e entregas (romaneios)
// na cooperativa, com o cruzamento das entregas com a Coleta da safra.

import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { CruzamentoRomaneio } from "@/lib/capal/consulta";
import { BarsH, Legenda, MedidorFaixa, type Tom } from "@/visual";
import {
  CamposBrutos,
  Carregando,
  Erro,
  LinhaTabela,
  Selo,
  SubAbas,
  Vazio,
  cabeca,
  num,
  td,
  th,
} from "./ui";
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

const SELO_CRUZAMENTO: Record<CruzamentoRomaneio, { tom: Tom; rotulo: string }> = {
  encontrado: { tom: "ok", rotulo: "✓ Na Coleta" },
  so_capal: { tom: "warn", rotulo: "⚠ Só na CAPAL" },
  peso_difere: { tom: "error", rotulo: "Peso difere" },
};

export function ProducaoCapal({ safraId }: { safraId: string | undefined }) {
  const [sub, setSub] = useState<Sub>("graos");
  return (
    <div className="sup sup--estatico overflow-hidden">
      <SubAbas abas={SUBS} atual={sub} aoTrocar={setSub} rotulo="Seções de Grãos CAPAL" />
      {sub === "graos" && <SaldoGraos />}
      {sub === "vendas" && <VendasFuturas />}
      {sub === "entregas" &&
        (safraId ? (
          <Entregas safraId={safraId} />
        ) : (
          <Vazio>Escolha uma safra no seletor acima.</Vazio>
        ))}
      <p className="border-t border-[var(--sup-linha)] bg-[rgba(28,25,23,.018)] px-4 py-2.5 texto-micro text-ink-3">
        Dados da coleta diária na CAPAL. Matrículas e acesso em{" "}
        <Link to="/ajustes" className="text-accent-ink underline">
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
  if (isLoading || !data) return <Carregando />;
  if (!data.linhas.length) return <Vazio>Ainda sem posição de saldo de grãos.</Vazio>;
  const maior = Math.max(...porProduto.map(([, v]) => v), 1);
  const totalKg = porProduto.reduce((s, [, kg]) => s + kg, 0);
  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="rolagem-x overflow-auto rounded-xl border border-[var(--sup-linha)] bg-surface">
        <table className="w-full min-w-[680px]">
          <thead className={cabeca}>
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
            {data.linhas.map((p, i) => (
              <LinhaTabela key={p.id} indice={i} className="align-top">
                <td className={td}>
                  <div className="font-semibold text-ink">{p.produto ?? "—"}</div>
                  {!p.produto && <CamposBrutos dados={p.dados} />}
                </td>
                <td className={cn(td, "font-display")}>{p.safra ?? "—"}</td>
                <td className={cn(td, "font-display")}>{p.matricula}</td>
                <td className={cn(td, num)}>
                  {fmt(p.quantidade, 0)} {p.unidade ?? "kg"}
                </td>
                <td className={cn(td, num, "font-semibold")}>
                  {emKg(p) && p.quantidade != null ? fmt(Number(p.quantidade) / SACA_KG, 1) : "—"}
                </td>
                <td className={cn(td, "font-display tabular-nums")}>{dataBr(p.data_referencia)}</td>
              </LinhaTabela>
            ))}
          </tbody>
        </table>
      </div>
      <aside className="h-fit rounded-xl border border-[var(--sup-linha)] bg-surface p-3.5">
        <h3 className="font-display texto-corpo font-semibold text-ink">Por produto (sacas)</h3>
        <p className="mb-3 texto-micro text-ink-3">
          Total <b className="font-display text-ink">{fmt(totalKg / SACA_KG, 0)}</b> sacas
        </p>
        <BarsH
          itens={porProduto.map(([produto, kg]) => ({ rotulo: produto, valor: kg / SACA_KG }))}
          maximo={maior / SACA_KG}
          formatar={(v) => fmt(v, 0)}
          tom="accent"
        />
      </aside>
    </div>
  );
}

/** Fixado × disponível de uma venda futura, quando a CAPAL informa os dois. */
function FixadoDisponivel({
  fixado,
  disponivel,
}: {
  fixado: number | null;
  disponivel: number | null;
}) {
  if (fixado == null || disponivel == null) return <span className="text-ink-4">—</span>;
  const total = fixado + disponivel;
  if (total <= 0) return <span className="text-ink-4">—</span>;
  return (
    <MedidorFaixa
      altura={8}
      rotulo={`Fixado ${fmt(fixado, 0)} · Disponível ${fmt(disponivel, 0)}`}
      segmentos={[
        { chave: "fixado", rotulo: "Fixado", valor: (fixado / total) * 100, cor: "var(--accent)" },
        {
          chave: "disponivel",
          rotulo: "Disponível",
          valor: (disponivel / total) * 100,
          cor: "var(--accent)",
          claro: true,
        },
      ]}
    />
  );
}

function VendasFuturas() {
  const { data, error, isLoading } = useSWR<{ linhas: Posicao[] }>(
    "/capal/posicoes?tipo=vendas_futuras",
    apiFetch,
  );
  const porProduto = useMemo(() => {
    const m = new Map<string, { fixado: number; disponivel: number }>();
    for (const p of data?.linhas ?? []) {
      const f = numeroDe(p.dados["qtFixado"]);
      const d = numeroDe(p.dados["qtDisponivel"]);
      if (f == null || d == null) continue;
      const k = p.produto ?? "—";
      const a = m.get(k) ?? { fixado: 0, disponivel: 0 };
      m.set(k, { fixado: a.fixado + f, disponivel: a.disponivel + d });
    }
    return [...m.entries()];
  }, [data]);
  if (error) return <Erro erro={error} />;
  if (isLoading || !data) return <Carregando />;
  if (!data.linhas.length) return <Vazio>Sem vendas futuras na última posição.</Vazio>;
  return (
    <div>
      {porProduto.length > 0 && (
        <div className="flex flex-col gap-3 border-b border-[var(--sup-linha)] px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display texto-corpo font-semibold text-ink">
              Fixado × disponível por produto
            </h3>
            <Legenda
              itens={[
                { rotulo: "Fixado", cor: "var(--accent)" },
                { rotulo: "Disponível", cor: "color-mix(in oklab, var(--accent) 45%, white)" },
              ]}
            />
          </div>
          <ul className="grid gap-x-6 gap-y-3 [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))]">
            {porProduto.map(([produto, v]) => (
              <li key={produto} className="flex flex-col gap-1.5">
                <span className="flex justify-between texto-mini">
                  <span className="font-semibold text-ink">{produto}</span>
                  <span className="text-ink-3">
                    <b className="font-display text-ink">{fmt(v.fixado, 0)}</b> fixado ·{" "}
                    <b className="font-display text-ink">{fmt(v.disponivel, 0)}</b> disponível
                  </span>
                </span>
                <FixadoDisponivel fixado={v.fixado} disponivel={v.disponivel} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="rolagem-x overflow-auto">
        <table className="w-full min-w-[980px]">
          <thead className={cabeca}>
            <tr>
              <th className={th}>Saldo de</th>
              <th className={th}>Produto</th>
              <th className={th}>Cultura</th>
              <th className={th}>Matrícula</th>
              <th className={cn(th, "text-right")}>Venda futura</th>
              <th className={cn(th, "text-right")}>Fixado</th>
              <th className={cn(th, "text-right")}>Disponível</th>
              <th className={cn(th, "w-[140px]")}>Fixado × disponível</th>
              <th className={cn(th, "text-right")}>Saldo total</th>
            </tr>
          </thead>
          <tbody>
            {data.linhas.map((p, i) => (
              <LinhaTabela key={p.id} indice={i} className="align-top">
                <td className={td}>{ROTULO_LISTA_VENDAS[String(p.dados["_lista"])] ?? "—"}</td>
                <td className={td}>
                  <div className="font-semibold text-ink">{p.produto ?? "—"}</div>
                  {p.numero && (
                    <div className="font-display texto-micro text-ink-3">cód. {p.numero}</div>
                  )}
                </td>
                <td className={td}>{textoDe(p.dados["descrCultura"])}</td>
                <td className={cn(td, "font-display")}>{p.matricula}</td>
                <td className={cn(td, num)}>{fmt(numeroDe(p.dados["qtVendaFutura"]), 0)}</td>
                <td className={cn(td, num)}>{fmt(numeroDe(p.dados["qtFixado"]), 0)}</td>
                <td className={cn(td, num)}>{fmt(numeroDe(p.dados["qtDisponivel"]), 0)}</td>
                <td className={cn(td, "py-3.5")}>
                  <FixadoDisponivel
                    fixado={numeroDe(p.dados["qtFixado"])}
                    disponivel={numeroDe(p.dados["qtDisponivel"])}
                  />
                </td>
                <td className={cn(td, num, "font-semibold")}>{fmt(p.quantidade, 0)}</td>
              </LinhaTabela>
            ))}
          </tbody>
        </table>
      </div>
      <p className="px-4 py-2.5 texto-micro text-ink-3">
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
  if (isLoading || !data) return <Carregando />;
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
            <thead className={cabeca}>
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
              {data.linhas.map((r, i) => {
                const s = SELO_CRUZAMENTO[r.cruzamento];
                return (
                  <LinhaTabela key={r.id} indice={i}>
                    <td className={cn(td, "font-display tabular-nums")}>
                      {dataBr(r.data_referencia)}
                    </td>
                    <td className={cn(td, "font-display")}>{r.numero ?? "—"}</td>
                    <td className={cn(td, "text-ink")}>{r.produto ?? "—"}</td>
                    <td className={cn(td, num)}>{fmt(r.quantidade, 0)}</td>
                    <td className={cn(td, num)}>{umidade(r.dados)}</td>
                    <td className={cn(td, "font-display")}>{r.matricula}</td>
                    <td className={td}>
                      <Selo
                        tom={s.tom}
                        titulo={
                          r.diferenca_kg != null
                            ? `Coleta: ${fmt(r.peso_coleta, 0)} kg · diferença ${fmt(r.diferenca_kg, 0)} kg`
                            : undefined
                        }
                      >
                        {s.rotulo}
                      </Selo>
                    </td>
                  </LinhaTabela>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--sup-linha)] px-4 py-3 texto-mini text-ink-2">
        <span>
          Período da safra: <b className="font-display text-ink">{dataBr(data.janela.inicio)}</b> a{" "}
          <b className="font-display text-ink">{dataBr(data.janela.fim)}</b>
        </span>
        <span className="text-ok">✓ {cont("encontrado")} encontrados</span>
        <span className="text-warn">⚠ {cont("so_capal")} só na CAPAL</span>
        <span className="text-error-strong">{cont("peso_difere")} com peso diferente</span>
        <span className="text-ink-3">{data.so_na_coleta} romaneios só na Coleta</span>
      </div>
    </>
  );
}
