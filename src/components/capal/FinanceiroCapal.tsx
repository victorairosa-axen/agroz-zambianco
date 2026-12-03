// Financeiro › CAPAL: conta movimento e títulos por matrícula, saldos e limites
// e a situação das coletas. Dados vindos do coletor diário (scripts/capal).

import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { hojeBrasil, somarDias, type ResumoExtrato } from "@/lib/capal/consulta";
import { cn } from "@/lib/utils";
import { dataHora, type ContaCapal } from "./tipos";
import { CamposBrutos, Cartao, Erro, Selo, SeloSituacao, SubAbas, Vazio, num, td, th } from "./ui";
import { dataBr, fmt } from "./formato";

interface ContaComSaldo extends ContaCapal {
  saldo: number | null;
  saldo_em: string | null;
  a_pagar_30d: number;
  vencido: number;
  ultima_resumo:
    | (ContaCapal["ultima_resumo"] & {
        conferencia?: {
          extrato: boolean | null;
          titulos: boolean | null;
          titulos_x_saldos?: boolean | null;
        };
      })
    | null;
}
interface RespStatus {
  hoje: string;
  contas: ContaComSaldo[];
}
interface LinhaExtrato {
  id: string;
  matricula: string | null;
  data: string;
  historico: string;
  observacao: string | null;
  tipo: string;
  valor: number;
  saldo_informado: number | null;
  categoria: string | null;
}
interface RespExtrato {
  linhas: LinhaExtrato[];
  resumo: ResumoExtrato[];
  limite_atingido: boolean;
}
interface Titulo {
  id: string;
  matricula_origem: string;
  documento: string;
  descricao: string | null;
  data_vencimento: string;
  valor_titulo: number;
  valor_pago: number;
  valor_pendente: number;
  situacao: string;
  status_original: string | null;
}
interface RespTitulos {
  hoje: string;
  linhas: Titulo[];
  limite_atingido: boolean;
  previsto_mes: { ano: number; mes: number; previsto: number; titulos: number };
}
interface Posicao {
  id: string;
  matricula: string;
  data_referencia: string;
  produto: string | null;
  valor: number | null;
  dados: Record<string, unknown>;
}
interface Coleta {
  id: string;
  matricula: string;
  status: string;
  iniciada_em: string;
  concluida_em: string | null;
  tipos: string[];
  erros_por_tipo: Record<string, string>;
  erro: string | null;
  resumo: { novos?: Record<string, number> } | null;
}

type Sub = "extrato" | "titulos" | "saldos" | "coletas";
const SUBS: [Sub, string][] = [
  ["extrato", "Extrato"],
  ["titulos", "Títulos a pagar"],
  ["saldos", "Saldos e limites"],
  ["coletas", "Coletas"],
];
type Atalho = "mes" | "30d" | "ano" | "livre";
const SITUACOES: [string, string][] = [
  ["pendente,parcial", "Em aberto"],
  ["pendente", "Pendente"],
  ["parcial", "Parcial"],
  ["quitado", "Quitado"],
  ["cancelado", "Cancelado"],
  ["", "Todas"],
];
const SELO_TITULO: Record<string, string> = {
  pendente: "text-agro-amber bg-agro-amber/10",
  parcial: "text-agro-blue bg-agro-blue/10",
  quitado: "text-agro-green bg-agro-green/10",
  cancelado: "text-muted-foreground bg-muted",
};
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function periodoDo(atalho: Atalho, livre: { inicio: string; fim: string }) {
  const hoje = hojeBrasil();
  if (atalho === "30d") return { inicio: somarDias(hoje, -30), fim: hoje };
  if (atalho === "ano")
    return { inicio: `${hoje.slice(0, 4)}-01-01`, fim: `${hoje.slice(0, 4)}-12-31` };
  if (atalho === "livre") return livre;
  const [a, m] = [Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7))];
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { inicio: `${hoje.slice(0, 7)}-01`, fim: `${hoje.slice(0, 7)}-${ultimo}` };
}

const campo =
  "h-9 rounded-lg border border-border bg-background px-3 text-[12.5px] focus:outline-none focus:ring-1 focus:ring-agro-green";
const rotuloCampo = "text-[9px] font-bold uppercase tracking-[0.16em] text-muted-foreground";

export function FinanceiroCapal() {
  const status = useSWR<RespStatus>("/capal/status", apiFetch, { refreshInterval: 120000 });
  const [sel, setSel] = useState<string[]>([]);
  const [sub, setSub] = useState<Sub>("extrato");
  const [atalho, setAtalho] = useState<Atalho>("mes");
  const [livre, setLivre] = useState(() => periodoDo("mes", { inicio: "", fim: "" }));
  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState("pendente,parcial");

  const periodo = periodoDo(atalho, livre);
  const qs = (extra: Record<string, string> = {}) =>
    new URLSearchParams({
      ...(sel.length ? { matriculas: sel.join(",") } : {}),
      ...extra,
    }).toString();

  const contas = status.data?.contas ?? [];
  const visiveis = sel.length ? contas.filter((c) => sel.includes(c.matricula)) : contas;
  const alternar = (m: string) =>
    setSel((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]));

  if (status.error) return <Erro erro={status.error} />;
  if (status.data && !contas.length)
    return (
      <Cartao titulo="CAPAL">
        <Vazio>
          Nenhuma matrícula cadastrada. Cadastre em{" "}
          <Link to="/ajustes" className="font-semibold text-agro-green underline">
            Ajustes › Contas CAPAL
          </Link>
          .
        </Vazio>
      </Cartao>
    );

  const soma = (f: (c: ContaComSaldo) => number | null) =>
    visiveis.reduce((s, c) => s + (f(c) ?? 0), 0);

  return (
    <div className="flex flex-col gap-4">
      {/* faixa de matrículas */}
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(220px,1fr))]">
        <button
          type="button"
          onClick={() => setSel([])}
          className={cn(
            "rounded-xl border bg-card p-3 text-left transition-colors",
            !sel.length ? "border-agro-green ring-1 ring-agro-green" : "border-border",
          )}
        >
          <h3 className="text-[12px] font-bold uppercase tracking-wide">Todas</h3>
          <div className="mt-2 font-mono text-[17px] font-semibold">
            R$ {fmt(soma((c) => c.saldo))}
          </div>
          <div className="text-[11px] text-muted-foreground">
            a pagar 30 dias: <b className="font-mono">R$ {fmt(soma((c) => c.a_pagar_30d))}</b>
          </div>
        </button>
        {contas.map((c) => (
          <button
            key={c.matricula}
            type="button"
            onClick={() => alternar(c.matricula)}
            className={cn(
              "rounded-xl border bg-card p-3 text-left transition-colors",
              sel.includes(c.matricula)
                ? "border-agro-green ring-1 ring-agro-green"
                : "border-border",
              !c.ativa && "opacity-60",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="truncate text-[12px] font-bold">
                {c.matricula}
                {c.titular ? ` · ${c.titular}` : ""}
              </h3>
              <SeloSituacao s={c} />
            </div>
            <div className="mt-2 font-mono text-[17px] font-semibold">
              {c.saldo === null ? "—" : `R$ ${fmt(c.saldo)}`}
            </div>
            <div className="text-[11px] text-muted-foreground">
              a pagar 30 dias: <b className="font-mono">R$ {fmt(c.a_pagar_30d)}</b>
              {c.vencido > 0 && (
                <span className="ml-2 text-destructive">
                  vencido <b className="font-mono">R$ {fmt(c.vencido)}</b>
                </span>
              )}
            </div>
            <div className="mt-1 text-[10px] text-muted-foreground">
              {c.ultima_boa_em
                ? `Atualizado em ${dataHora(c.ultima_boa_em)}`
                : "Ainda não coletado"}
            </div>
          </button>
        ))}
      </div>

      {/* filtros */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <label className="flex flex-col gap-1">
          <span className={rotuloCampo}>Período</span>
          <select
            className={campo}
            value={atalho}
            onChange={(e) => setAtalho(e.target.value as Atalho)}
          >
            <option value="mes">Mês corrente</option>
            <option value="30d">Últimos 30 dias</option>
            <option value="ano">Ano</option>
            <option value="livre">Escolher datas</option>
          </select>
        </label>
        {atalho === "livre" && (
          <>
            <label className="flex flex-col gap-1">
              <span className={rotuloCampo}>De</span>
              <input
                type="date"
                className={campo}
                value={livre.inicio}
                onChange={(e) => setLivre((l) => ({ ...l, inicio: e.target.value }))}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={rotuloCampo}>Até</span>
              <input
                type="date"
                className={campo}
                value={livre.fim}
                onChange={(e) => setLivre((l) => ({ ...l, fim: e.target.value }))}
              />
            </label>
          </>
        )}
        <label className="flex min-w-[200px] flex-1 flex-col gap-1">
          <span className={rotuloCampo}>Buscar</span>
          <input
            className={campo}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Histórico, descrição ou documento"
          />
        </label>
        {sub === "titulos" && (
          <label className="flex flex-col gap-1">
            <span className={rotuloCampo}>Situação</span>
            <select
              className={campo}
              value={situacao}
              onChange={(e) => setSituacao(e.target.value)}
            >
              {SITUACOES.map(([v, r]) => (
                <option key={v} value={v}>
                  {r}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card">
        <SubAbas abas={SUBS} atual={sub} aoTrocar={setSub} />
        {sub === "extrato" && <Extrato chave={`/capal/extrato?${qs({ ...periodo, busca })}`} />}
        {sub === "titulos" && (
          <Titulos
            chave={`/capal/titulos?${qs({ ...periodo, busca, situacao })}`}
            contas={visiveis}
          />
        )}
        {sub === "saldos" && <Saldos chave={`/capal/posicoes?${qs({ tipo: "saldos" })}`} />}
        {sub === "coletas" && <Coletas chave={`/capal/coletas?${qs()}`} contas={visiveis} />}
      </div>
    </div>
  );
}

function Extrato({ chave }: { chave: string }) {
  const { data, error, isLoading } = useSWR<RespExtrato>(chave, apiFetch);
  if (error) return <Erro erro={error} />;
  if (isLoading || !data) return <Vazio>Carregando…</Vazio>;
  if (!data.linhas.length) return <Vazio>Sem lançamentos no período.</Vazio>;
  return (
    <>
      <div className="rolagem-x overflow-auto">
        <table className="w-full min-w-[860px]">
          <thead className="bg-muted text-left">
            <tr>
              <th className={th}>Data</th>
              <th className={th}>Matrícula</th>
              <th className={th}>Histórico</th>
              <th className={th}>Documento</th>
              <th className={cn(th, "text-right")}>Entrada</th>
              <th className={cn(th, "text-right")}>Saída</th>
              <th className={cn(th, "text-right")}>Saldo</th>
              <th className={th}>Categoria</th>
            </tr>
          </thead>
          <tbody>
            {data.linhas.map((l) => (
              <tr key={l.id} className="border-b border-border hover:bg-muted/30">
                <td className={cn(td, "font-mono")}>{dataBr(l.data)}</td>
                <td className={cn(td, "font-mono")}>{l.matricula}</td>
                <td className={td}>{l.historico}</td>
                <td className={cn(td, "font-mono text-muted-foreground")}>
                  {l.observacao?.replace(/^Doc\.\s*/, "") ?? "—"}
                </td>
                <td className={cn(td, num, "text-agro-green")}>
                  {l.tipo === "entrada" ? fmt(l.valor) : ""}
                </td>
                <td className={cn(td, num, "text-destructive")}>
                  {l.tipo === "saida" ? fmt(l.valor) : ""}
                </td>
                <td className={cn(td, num)}>{fmt(l.saldo_informado)}</td>
                <td className={td}>
                  {l.categoria ?? <span className="text-agro-amber">sem categoria</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-col gap-1 border-t border-border px-4 py-3 text-[12px]">
        {data.resumo.map((r) => (
          <div key={r.matricula} className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <b className="font-mono">{r.matricula}</b>
            <span>
              Saldo inicial <b className="font-mono">{fmt(r.saldo_inicial)}</b>
            </span>
            <span>
              Entradas <b className="font-mono text-agro-green">{fmt(r.entradas)}</b>
            </span>
            <span>
              Saídas <b className="font-mono text-destructive">{fmt(r.saidas)}</b>
            </span>
            <span>
              Saldo final <b className="font-mono">{fmt(r.saldo_final)}</b>
            </span>
            {r.saldo_confere === true && (
              <Selo classe="text-agro-green bg-agro-green/10">Saldo confere</Selo>
            )}
            {r.saldo_confere === false && (
              <Selo classe="text-destructive bg-destructive/10">Saldo não fecha</Selo>
            )}
          </div>
        ))}
        {data.limite_atingido && (
          <span className="text-agro-amber">
            Mostrando os primeiros 5.000 lançamentos: reduza o período.
          </span>
        )}
        <span className="text-muted-foreground">
          A categoria se ajusta em{" "}
          <Link to="/financeiro" search={{ aba: "extrato" }} className="text-agro-green underline">
            Extrato e classificação
          </Link>{" "}
          (conta &quot;CAPAL &lt;matrícula&gt;&quot;), com as mesmas regras.
        </span>
      </div>
    </>
  );
}

function Titulos({ chave, contas }: { chave: string; contas: ContaComSaldo[] }) {
  const { data, error, isLoading } = useSWR<RespTitulos>(chave, apiFetch);
  const grupos = useMemo(() => {
    const g = new Map<string, Titulo[]>();
    for (const t of data?.linhas ?? []) {
      const k = t.data_vencimento.slice(0, 7);
      g.set(k, [...(g.get(k) ?? []), t]);
    }
    return [...g.entries()];
  }, [data]);
  if (error) return <Erro erro={error} />;
  if (isLoading || !data) return <Vazio>Carregando…</Vazio>;
  const pendente = data.linhas.reduce((s, t) => s + Number(t.valor_pendente), 0);
  const juntar = (conf: (boolean | null | undefined)[]) =>
    conf.some((c) => c === false) ? false : conf.some((c) => c === true) ? true : null;
  const confere = juntar(contas.map((c) => c.ultima_resumo?.conferencia?.titulos));
  // em aberto na leitura × vencido + a vencer da posição de saldos, na última coleta
  const confereSaldos = juntar(contas.map((c) => c.ultima_resumo?.conferencia?.titulos_x_saldos));
  const pm = data.previsto_mes;
  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[1fr_260px]">
      <div className="overflow-hidden rounded-lg border border-border">
        {!data.linhas.length ? (
          <Vazio>Sem títulos no período e na situação escolhidos.</Vazio>
        ) : (
          <div className="rolagem-x overflow-auto">
            <table className="w-full min-w-[820px]">
              <thead className="bg-muted text-left">
                <tr>
                  <th className={th}>Vencimento</th>
                  <th className={th}>Matrícula</th>
                  <th className={th}>Documento</th>
                  <th className={th}>Descrição</th>
                  <th className={cn(th, "text-right")}>Valor</th>
                  <th className={cn(th, "text-right")}>Pago</th>
                  <th className={cn(th, "text-right")}>Pendente</th>
                  <th className={th}>Situação</th>
                </tr>
              </thead>
              {grupos.map(([mes, ts]) => (
                <tbody key={mes}>
                  <tr className="bg-muted/40">
                    <td
                      colSpan={8}
                      className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground"
                    >
                      {MESES[Number(mes.slice(5, 7)) - 1]} / {mes.slice(0, 4)} · pendente R${" "}
                      {fmt(ts.reduce((s, t) => s + Number(t.valor_pendente), 0))}
                    </td>
                  </tr>
                  {ts.map((t) => {
                    const vencido =
                      t.data_vencimento < data.hoje &&
                      (t.situacao === "pendente" || t.situacao === "parcial");
                    return (
                      <tr key={t.id} className="border-b border-border hover:bg-muted/30">
                        <td
                          className={cn(
                            td,
                            "font-mono",
                            vencido && "font-semibold text-destructive",
                          )}
                        >
                          {dataBr(t.data_vencimento)}
                        </td>
                        <td className={cn(td, "font-mono")}>{t.matricula_origem}</td>
                        <td className={cn(td, "font-mono")}>{t.documento}</td>
                        <td className={td}>{t.descricao ?? "—"}</td>
                        <td className={cn(td, num)}>{fmt(t.valor_titulo)}</td>
                        <td className={cn(td, num)}>{fmt(t.valor_pago)}</td>
                        <td className={cn(td, num, vencido && "text-destructive")}>
                          {fmt(t.valor_pendente)}
                        </td>
                        <td className={td}>
                          <Selo
                            classe={SELO_TITULO[t.situacao] ?? "bg-muted"}
                            titulo={t.status_original ?? undefined}
                          >
                            {vencido ? "Vencido" : t.situacao}
                          </Selo>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-4 border-t border-border px-4 py-3 text-[12px]">
          <span>
            Total pendente <b className="font-mono">R$ {fmt(pendente)}</b>
          </span>
          {confere === true && (
            <Selo classe="text-agro-green bg-agro-green/10">Total confere com a CAPAL</Selo>
          )}
          {confere === false && (
            <Selo classe="text-destructive bg-destructive/10">Total não fecha com a CAPAL</Selo>
          )}
          {confereSaldos === true && (
            <Selo classe="text-agro-green bg-agro-green/10">
              Em aberto bate com Saldos e limites
            </Selo>
          )}
          {confereSaldos === false && (
            <Selo
              classe="text-agro-amber bg-agro-amber/10"
              titulo="Os títulos lidos (1 ano antes a 1 ano depois) não somam o vencido + a vencer da posição de saldos da CAPAL"
            >
              Em aberto difere de Saldos e limites
            </Selo>
          )}
          {data.limite_atingido && (
            <span className="text-agro-amber">Mostrando os primeiros 5.000 títulos.</span>
          )}
        </div>
      </div>
      <aside className="h-fit rounded-lg border border-border p-3 text-[12px]">
        <h3 className="text-[11px] font-bold uppercase tracking-wide">Quadro mensal × títulos</h3>
        <p className="mb-2 text-[11px] text-muted-foreground">
          {MESES[pm.mes - 1]} / {pm.ano} · só informativo, nada é gravado
        </p>
        <div className="flex justify-between">
          <span>Previsto no quadro</span>
          <b className="font-mono">R$ {fmt(pm.previsto)}</b>
        </div>
        <div className="flex justify-between">
          <span>Títulos do mês</span>
          <b className="font-mono">R$ {fmt(pm.titulos)}</b>
        </div>
        <div className="mt-1 flex justify-between border-t border-border pt-1">
          <span>Diferença</span>
          <b className="font-mono">R$ {fmt(pm.titulos - pm.previsto)}</b>
        </div>
      </aside>
    </div>
  );
}

function Saldos({ chave }: { chave: string }) {
  const { data, error, isLoading } = useSWR<{ linhas: Posicao[] }>(chave, apiFetch);
  if (error) return <Erro erro={error} />;
  if (isLoading || !data) return <Vazio>Carregando…</Vazio>;
  if (!data.linhas.length) return <Vazio>Ainda sem posição de saldos e limites.</Vazio>;
  return (
    <div className="rolagem-x overflow-auto">
      <table className="w-full min-w-[720px]">
        <thead className="bg-muted text-left">
          <tr>
            <th className={th}>Posição de</th>
            <th className={th}>Matrícula</th>
            <th className={th}>Item</th>
            <th className={cn(th, "text-right")}>Valor</th>
          </tr>
        </thead>
        <tbody>
          {data.linhas.map((p) => (
            <tr key={p.id} className="border-b border-border align-top hover:bg-muted/30">
              <td className={cn(td, "font-mono")}>{dataBr(p.data_referencia)}</td>
              <td className={cn(td, "font-mono")}>{p.matricula}</td>
              <td className={td}>
                {p.produto && <div className="font-semibold">{p.produto}</div>}
                {/* saldo da raiz traz só { campo }; item de lista mostra os campos */}
                {!("campo" in p.dados) && <CamposBrutos dados={p.dados} />}
              </td>
              <td className={cn(td, num)}>{fmt(p.valor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const SELO_COLETA: Record<string, string> = {
  concluida: "text-agro-green bg-agro-green/10",
  parcial: "text-agro-amber bg-agro-amber/10",
  falha: "text-destructive bg-destructive/10",
  em_andamento: "text-agro-blue bg-agro-blue/10",
};

function Coletas({ chave, contas }: { chave: string; contas: ContaComSaldo[] }) {
  const { data, error } = useSWR<{ coletas: Coleta[] }>(chave, apiFetch);
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="rolagem-x overflow-auto rounded-lg border border-border">
        <table className="w-full min-w-[760px]">
          <thead className="bg-muted text-left">
            <tr>
              <th className={th}>Matrícula</th>
              <th className={th}>Coleta diária</th>
              <th className={th}>Última coleta</th>
              <th className={th}>Situação</th>
              <th className={th}>Tipos com falha</th>
              <th className={th}>Novos na última</th>
            </tr>
          </thead>
          <tbody>
            {contas.map((c) => (
              <tr key={c.matricula} className="border-b border-border">
                <td className={cn(td, "font-mono")}>
                  {c.matricula}
                  {c.titular ? (
                    <span className="ml-1 font-sans text-muted-foreground">· {c.titular}</span>
                  ) : null}
                </td>
                <td className={td}>{c.ativa ? "Ligada" : "Pausada"}</td>
                <td className={cn(td, "font-mono")}>
                  {dataHora(c.ultima_concluida_em ?? c.ultima_iniciada_em)}
                </td>
                <td className={td}>
                  <SeloSituacao s={c} />
                </td>
                <td className={cn(td, "text-[11px]")}>
                  {Object.keys(c.ultima_erros_por_tipo ?? {}).join(", ") || "—"}
                </td>
                <td className={cn(td, "text-[11px]")}>
                  {Object.entries(c.ultima_resumo?.novos ?? {})
                    .map(([k, v]) => `${v} ${k}`)
                    .join(", ") || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Cadastro, senha, pausa e teste de acesso ficam em{" "}
        <Link to="/ajustes" className="text-agro-green underline">
          Ajustes › Contas CAPAL
        </Link>
        .
      </p>
      <Cartao titulo="Últimas 30 execuções">
        <Erro erro={error} />
        {!data?.coletas.length ? (
          <Vazio>Nenhuma coleta recebida ainda.</Vazio>
        ) : (
          <div className="rolagem-x overflow-auto">
            <table className="w-full min-w-[760px]">
              <thead className="bg-muted text-left">
                <tr>
                  <th className={th}>Início</th>
                  <th className={th}>Matrícula</th>
                  <th className={th}>Situação</th>
                  <th className={th}>Gravado</th>
                  <th className={th}>Mensagem</th>
                </tr>
              </thead>
              <tbody>
                {data.coletas.map((k) => (
                  <tr key={k.id} className="border-b border-border align-top">
                    <td className={cn(td, "font-mono")}>{dataHora(k.iniciada_em)}</td>
                    <td className={cn(td, "font-mono")}>{k.matricula}</td>
                    <td className={td}>
                      <Selo classe={SELO_COLETA[k.status] ?? "bg-muted"}>
                        {k.status.replace("_", " ")}
                      </Selo>
                    </td>
                    <td className={cn(td, "text-[11px]")}>
                      {Object.entries(k.resumo?.novos ?? {})
                        .map(([t, v]) => `${v} ${t}`)
                        .join(", ") || "—"}
                    </td>
                    <td className={cn(td, "max-w-[360px] text-[11px] text-muted-foreground")}>
                      {k.erro ?? (Object.values(k.erros_por_tipo ?? {}).join(" · ") || "—")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>
    </div>
  );
}
