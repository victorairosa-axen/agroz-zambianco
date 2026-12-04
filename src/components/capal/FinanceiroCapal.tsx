// Financeiro › CAPAL: conta movimento e títulos por matrícula, saldos e limites
// e a situação das coletas. Dados vindos do coletor diário (scripts/capal).

import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import useSWR from "swr";
import { AlertTriangle, CalendarClock, ShieldCheck, Wallet } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { hojeBrasil, somarDias, type ResumoExtrato } from "@/lib/capal/consulta";
import { cn } from "@/lib/utils";
import {
  BarraSelecao,
  BarraProgresso,
  EntradaEscalonada,
  FaixaDetalhe,
  KpiCartao,
  LinhaDoTempo,
  NumerosDetalhe,
  Pilulas,
  type EstadoEtapa,
} from "@/visual";
import { dataHora, type ContaCapal } from "./tipos";
import {
  CamposBrutos,
  Carregando,
  Cartao,
  Erro,
  LinhaTabela,
  Selo,
  SeloSituacao,
  SubAbas,
  Vazio,
  cabeca,
  num,
  td,
  th,
} from "./ui";
import { MESES, TOM_COLETA, TOM_TITULO } from "./estilo";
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
const ATALHOS: { id: Atalho; rotulo: string }[] = [
  { id: "mes", rotulo: "Mês corrente" },
  { id: "30d", rotulo: "Últimos 30 dias" },
  { id: "ano", rotulo: "Ano" },
  { id: "livre", rotulo: "Escolher datas" },
];
const SITUACOES: [string, string][] = [
  ["pendente,parcial", "Em aberto"],
  ["pendente", "Pendente"],
  ["parcial", "Parcial"],
  ["quitado", "Quitado"],
  ["cancelado", "Cancelado"],
  ["", "Todas"],
];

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
  "h-9 rounded-lg border border-border-strong bg-surface px-3 texto-pequeno text-ink transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25";
const rotuloCampo = "texto-micro font-bold uppercase tracking-[0.08em] text-ink-3";
const reais = (v: number) => `R$ ${fmt(v)}`;
/** Junta a conferência de várias matrículas: uma que não fecha basta para "não fecha". */
const juntar = (conf: (boolean | null | undefined)[]) =>
  conf.some((c) => c === false) ? false : conf.some((c) => c === true) ? true : null;

function SeloConferencia({ rotulo, ok }: { rotulo: string; ok: boolean | null }) {
  if (ok === null) return null;
  return <Selo tom={ok ? "ok" : "error"}>{`${rotulo}: ${ok ? "confere" : "não fecha"}`}</Selo>;
}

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
          <Link to="/ajustes" className="font-semibold text-accent-ink underline">
            Ajustes › Contas CAPAL
          </Link>
          .
        </Vazio>
      </Cartao>
    );

  const soma = (f: (c: ContaComSaldo) => number | null) =>
    visiveis.reduce((s, c) => s + (f(c) ?? 0), 0);
  const confExtrato = juntar(visiveis.map((c) => c.ultima_resumo?.conferencia?.extrato));
  const confTitulos = juntar(visiveis.map((c) => c.ultima_resumo?.conferencia?.titulos));
  const confGeral = juntar([confExtrato, confTitulos]);
  const carregando = !status.data;
  const vencido = soma((c) => c.vencido);
  const filtros = [
    ...sel.map((m) => ({ id: `m:${m}`, rotulo: `Matrícula ${m}` })),
    ...(busca ? [{ id: "busca", rotulo: `Busca: ${busca}` }] : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* indicadores da seleção */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCartao
          rotulo="Saldo na conta movimento"
          valor={soma((c) => c.saldo)}
          formato={reais}
          icone={Wallet}
          carregando={carregando}
          apoio={
            sel.length ? `${sel.length} de ${contas.length} matrículas` : "Todas as matrículas"
          }
          indice={0}
        />
        <KpiCartao
          rotulo="A pagar em 30 dias"
          valor={soma((c) => c.a_pagar_30d)}
          formato={reais}
          icone={CalendarClock}
          carregando={carregando}
          indice={1}
        />
        <KpiCartao
          rotulo="Vencido"
          valor={vencido}
          formato={reais}
          icone={AlertTriangle}
          carregando={carregando}
          apoio={vencido > 0 ? <Selo tom="error">Há títulos vencidos</Selo> : undefined}
          indice={2}
        />
        <KpiCartao
          rotulo="Conferência da última coleta"
          valor={confGeral === null ? "—" : confGeral ? "Confere" : "Não fecha"}
          icone={ShieldCheck}
          carregando={carregando}
          apoio={
            confGeral === null ? (
              "Sem coleta conferida"
            ) : (
              <span className="flex flex-wrap gap-1.5">
                <SeloConferencia rotulo="Extrato" ok={confExtrato} />
                <SeloConferencia rotulo="Títulos" ok={confTitulos} />
              </span>
            )
          }
          indice={3}
        />
      </div>

      {/* faixa de matrículas */}
      <EntradaEscalonada className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(220px,1fr))]">
        <button
          key="todas"
          type="button"
          onClick={() => setSel([])}
          aria-pressed={!sel.length}
          className={cn(
            "sup sup--estatico sup--interativo h-full w-full p-3.5 text-left",
            !sel.length && "border-accent! ring-2 ring-accent/25",
          )}
        >
          <h3 className="texto-micro font-bold uppercase tracking-[0.08em] text-ink-3">Todas</h3>
          <div className="mt-2 font-display texto-subtitulo font-semibold text-ink">
            {contas.length} {contas.length === 1 ? "matrícula" : "matrículas"}
          </div>
          <div className="texto-micro text-ink-3">Somadas nos indicadores acima</div>
        </button>
        {contas.map((c) => (
          <button
            key={c.matricula}
            type="button"
            onClick={() => alternar(c.matricula)}
            aria-pressed={sel.includes(c.matricula)}
            className={cn(
              "sup sup--estatico sup--interativo h-full w-full p-3.5 text-left",
              sel.includes(c.matricula) && "border-accent! ring-2 ring-accent/25",
              !c.ativa && "opacity-60",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="truncate texto-mini font-bold text-ink">
                {c.matricula}
                {c.titular ? ` · ${c.titular}` : ""}
              </h3>
              <SeloSituacao s={c} />
            </div>
            <div className="mt-2 font-display texto-subtitulo font-semibold tabular-nums text-ink">
              {c.saldo === null ? "—" : `R$ ${fmt(c.saldo)}`}
            </div>
            <div className="texto-micro text-ink-3">
              a pagar 30 dias: <b className="font-display text-ink-2">R$ {fmt(c.a_pagar_30d)}</b>
              {c.vencido > 0 && (
                <span className="ml-2 text-error-strong">
                  vencido <b className="font-display">R$ {fmt(c.vencido)}</b>
                </span>
              )}
            </div>
            <div className="mt-1 texto-micro text-ink-4">
              {c.ultima_boa_em
                ? `Atualizado em ${dataHora(c.ultima_boa_em)}`
                : "Ainda não coletado"}
            </div>
          </button>
        ))}
      </EntradaEscalonada>

      {/* filtros */}
      <div className="sup sup--estatico flex flex-col gap-3 px-4 py-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <span className={rotuloCampo}>Período</span>
            <BarraSelecao opcoes={ATALHOS} ativa={atalho} aoTrocar={setAtalho} rotulo="Período" />
          </div>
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
        </div>
        {sub === "titulos" && (
          <div className="flex flex-col gap-1">
            <span className={rotuloCampo}>Situação</span>
            <div className="overflow-x-auto">
              <BarraSelecao
                opcoes={SITUACOES.map(([id, rotulo]) => ({ id, rotulo }))}
                ativa={situacao}
                aoTrocar={setSituacao}
                rotulo="Situação"
                tamanho="sm"
              />
            </div>
          </div>
        )}
        {filtros.length > 0 && (
          <Pilulas
            itens={filtros}
            rotulo="Filtros ativos"
            aoRemover={(id) => (id === "busca" ? setBusca("") : alternar(id.slice(2)))}
            aoLimpar={() => {
              setSel([]);
              setBusca("");
            }}
          />
        )}
      </div>

      <div className="sup sup--estatico overflow-hidden">
        <SubAbas abas={SUBS} atual={sub} aoTrocar={setSub} rotulo="Seções da CAPAL" />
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
  if (isLoading || !data) return <Carregando />;
  if (!data.linhas.length) return <Vazio>Sem lançamentos no período.</Vazio>;
  return (
    <>
      <div className="rolagem-x overflow-auto">
        <table className="w-full min-w-[860px]">
          <thead className={cabeca}>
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
            {data.linhas.map((l, i) => (
              <LinhaTabela key={l.id} indice={i}>
                <td className={cn(td, "font-display tabular-nums")}>{dataBr(l.data)}</td>
                <td className={cn(td, "font-display")}>{l.matricula}</td>
                <td className={cn(td, "text-ink")}>{l.historico}</td>
                <td className={cn(td, "font-display text-ink-3")}>
                  {l.observacao?.replace(/^Doc\.\s*/, "") ?? "—"}
                </td>
                <td className={cn(td, num, "text-ok")}>
                  {l.tipo === "entrada" ? fmt(l.valor) : ""}
                </td>
                <td className={cn(td, num, "text-error-strong")}>
                  {l.tipo === "saida" ? fmt(l.valor) : ""}
                </td>
                <td className={cn(td, num)}>{fmt(l.saldo_informado)}</td>
                <td className={td}>
                  {l.categoria ?? <span className="font-medium text-warn">sem categoria</span>}
                </td>
              </LinhaTabela>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-col gap-2 border-t border-[var(--sup-linha)] bg-[rgba(28,25,23,.018)] px-4 py-3 texto-mini text-ink-2">
        {data.resumo.map((r) => (
          <div key={r.matricula} className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <b className="font-display text-ink">{r.matricula}</b>
            <span>
              Saldo inicial <b className="font-display text-ink">{fmt(r.saldo_inicial)}</b>
            </span>
            <span>
              Entradas <b className="font-display text-ok">{fmt(r.entradas)}</b>
            </span>
            <span>
              Saídas <b className="font-display text-error-strong">{fmt(r.saidas)}</b>
            </span>
            <span>
              Saldo final <b className="font-display text-ink">{fmt(r.saldo_final)}</b>
            </span>
            {r.saldo_confere === true && <Selo tom="ok">Saldo confere</Selo>}
            {r.saldo_confere === false && <Selo tom="error">Saldo não fecha</Selo>}
          </div>
        ))}
        {data.limite_atingido && (
          <span className="font-medium text-warn">
            Mostrando os primeiros 5.000 lançamentos: reduza o período.
          </span>
        )}
        <span className="text-ink-3">
          A categoria se ajusta em{" "}
          <Link to="/financeiro" search={{ aba: "extrato" }} className="text-accent-ink underline">
            Extrato e classificação
          </Link>{" "}
          (conta &quot;CAPAL &lt;matrícula&gt;&quot;), com as mesmas regras.
        </span>
      </div>
    </>
  );
}

const rotuloMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} / ${mes.slice(0, 4)}`;

function Titulos({ chave, contas }: { chave: string; contas: ContaComSaldo[] }) {
  const { data, error, isLoading } = useSWR<RespTitulos>(chave, apiFetch);
  const [mesAberto, setMesAberto] = useState<string | null>(null);
  const grupos = useMemo(() => {
    const g = new Map<string, Titulo[]>();
    for (const t of data?.linhas ?? []) {
      const k = t.data_vencimento.slice(0, 7);
      g.set(k, [...(g.get(k) ?? []), t]);
    }
    return [...g.entries()];
  }, [data]);
  if (error) return <Erro erro={error} />;
  if (isLoading || !data) return <Carregando />;
  const pendente = data.linhas.reduce((s, t) => s + Number(t.valor_pendente), 0);
  const confere = juntar(contas.map((c) => c.ultima_resumo?.conferencia?.titulos));
  // em aberto na leitura × vencido + a vencer da posição de saldos, na última coleta
  const confereSaldos = juntar(contas.map((c) => c.ultima_resumo?.conferencia?.titulos_x_saldos));
  const pm = data.previsto_mes;
  const chavePm = `${pm.ano}-${String(pm.mes).padStart(2, "0")}`;
  const ehVencido = (t: Titulo) =>
    t.data_vencimento < data.hoje && (t.situacao === "pendente" || t.situacao === "parcial");
  const somaMes = (ts: Titulo[], f: (t: Titulo) => number) => ts.reduce((s, t) => s + f(t), 0);
  const pendentes = grupos.map(([mes, ts]) => ({
    mes,
    valor: somaMes(ts, (t) => Number(t.valor_pendente)),
  }));
  const maiorMes = Math.max(1, ...pendentes.map((p) => p.valor));
  const doMes = mesAberto ? grupos.find(([m]) => m === mesAberto)?.[1] : undefined;
  const alternarMes = (mes: string) => setMesAberto((m) => (m === mes ? null : mes));
  let indice = 0;
  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_260px]">
      <div className="overflow-hidden rounded-xl border border-[var(--sup-linha)] bg-surface">
        {!data.linhas.length ? (
          <Vazio>Sem títulos no período e na situação escolhidos.</Vazio>
        ) : (
          <div className="rolagem-x overflow-auto">
            <table className="w-full min-w-[820px]">
              <thead className={cabeca}>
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
                  <tr
                    className={cn(
                      "border-b border-[var(--sup-linha)]",
                      mesAberto === mes ? "bg-accent-soft" : "bg-[rgba(28,25,23,.028)]",
                    )}
                  >
                    <td colSpan={8} className="p-0">
                      <button
                        type="button"
                        onClick={() => alternarMes(mes)}
                        aria-pressed={mesAberto === mes}
                        title="Ver o mês no quadro ao lado"
                        className="w-full px-3 py-1.5 text-left texto-micro font-bold uppercase tracking-[0.08em] text-ink-3 transition-colors hover:text-accent-ink"
                      >
                        {MESES[Number(mes.slice(5, 7)) - 1]} / {mes.slice(0, 4)} · pendente R${" "}
                        {fmt(ts.reduce((s, t) => s + Number(t.valor_pendente), 0))}
                      </button>
                    </td>
                  </tr>
                  {ts.map((t) => {
                    const vencido = ehVencido(t);
                    return (
                      <LinhaTabela key={t.id} indice={indice++}>
                        <td
                          className={cn(
                            td,
                            "font-display tabular-nums",
                            vencido && "font-semibold text-error-strong",
                          )}
                        >
                          {dataBr(t.data_vencimento)}
                        </td>
                        <td className={cn(td, "font-display")}>{t.matricula_origem}</td>
                        <td className={cn(td, "font-display")}>{t.documento}</td>
                        <td className={td}>{t.descricao ?? "—"}</td>
                        <td className={cn(td, num)}>{fmt(t.valor_titulo)}</td>
                        <td className={cn(td, num)}>{fmt(t.valor_pago)}</td>
                        <td className={cn(td, num, vencido && "text-error-strong")}>
                          {fmt(t.valor_pendente)}
                        </td>
                        <td className={cn(td, "[&_.selo]:capitalize")}>
                          <Selo
                            tom={vencido ? "error" : (TOM_TITULO[t.situacao] ?? "neutro")}
                            titulo={t.status_original ?? undefined}
                          >
                            {vencido ? "Vencido" : t.situacao}
                          </Selo>
                        </td>
                      </LinhaTabela>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 border-t border-[var(--sup-linha)] bg-[rgba(28,25,23,.018)] px-4 py-3 texto-mini text-ink-2">
          <span>
            Total pendente <b className="font-display text-ink">R$ {fmt(pendente)}</b>
          </span>
          {confere === true && <Selo tom="ok">Total confere com a CAPAL</Selo>}
          {confere === false && <Selo tom="error">Total não fecha com a CAPAL</Selo>}
          {confereSaldos === true && <Selo tom="ok">Em aberto bate com Saldos e limites</Selo>}
          {confereSaldos === false && (
            <Selo
              tom="warn"
              titulo="Os títulos lidos (1 ano antes a 1 ano depois) não somam o vencido + a vencer da posição de saldos da CAPAL"
            >
              Em aberto difere de Saldos e limites
            </Selo>
          )}
          {data.limite_atingido && (
            <span className="font-medium text-warn">Mostrando os primeiros 5.000 títulos.</span>
          )}
        </div>
      </div>
      <aside className="h-fit rounded-xl border border-[var(--sup-linha)] bg-surface p-3.5 texto-mini text-ink-2">
        <h3 className="font-display texto-corpo font-semibold text-ink">Quadro mensal × títulos</h3>
        <p className="mb-3 texto-micro text-ink-3">
          {MESES[pm.mes - 1]} / {pm.ano} · só informativo, nada é gravado
        </p>
        <div className="flex justify-between py-0.5">
          <span>Previsto no quadro</span>
          <b className="font-display text-ink">R$ {fmt(pm.previsto)}</b>
        </div>
        <div className="flex justify-between py-0.5">
          <span>Títulos do mês</span>
          <b className="font-display text-ink">R$ {fmt(pm.titulos)}</b>
        </div>
        <div className="mt-1 flex justify-between border-t border-[var(--sup-linha)] pt-1.5">
          <span>Diferença</span>
          <b className="font-display text-ink">R$ {fmt(pm.titulos - pm.previsto)}</b>
        </div>

        {pendentes.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 texto-micro font-bold uppercase tracking-[0.08em] text-ink-3">
              Pendente por mês
            </p>
            <ul className="flex flex-col gap-1">
              {pendentes.map((p) => (
                <li key={p.mes}>
                  <button
                    type="button"
                    onClick={() => alternarMes(p.mes)}
                    aria-pressed={mesAberto === p.mes}
                    className={cn(
                      "flex w-full flex-col gap-1 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[rgba(28,25,23,.04)]",
                      mesAberto === p.mes && "bg-accent-soft hover:bg-accent-soft",
                    )}
                  >
                    <span className="flex justify-between">
                      <span className="font-semibold capitalize text-ink">{rotuloMes(p.mes)}</span>
                      <b className="font-display text-ink">R$ {fmt(p.valor)}</b>
                    </span>
                    <BarraProgresso
                      valor={(p.valor / maiorMes) * 100}
                      altura={6}
                      rotulo={`Pendente em ${rotuloMes(p.mes)}`}
                    />
                  </button>
                </li>
              ))}
            </ul>
            <FaixaDetalhe
              aberta={!!doMes}
              chave={mesAberto ?? ""}
              titulo={<span className="capitalize">{mesAberto ? rotuloMes(mesAberto) : ""}</span>}
              aoFechar={() => setMesAberto(null)}
            >
              {doMes && (
                <NumerosDetalhe
                  itens={[
                    { rotulo: "Títulos", valor: doMes.length },
                    { rotulo: "Valor", valor: fmt(somaMes(doMes, (t) => Number(t.valor_titulo))) },
                    { rotulo: "Pago", valor: fmt(somaMes(doMes, (t) => Number(t.valor_pago))) },
                    {
                      rotulo: "Pendente",
                      valor: fmt(somaMes(doMes, (t) => Number(t.valor_pendente))),
                    },
                    {
                      rotulo: "Vencidos",
                      valor: doMes.filter(ehVencido).length,
                      ...(doMes.some(ehVencido) ? { tom: "error" as const } : {}),
                    },
                    ...(mesAberto === chavePm
                      ? [
                          { rotulo: "Previsto no quadro", valor: fmt(pm.previsto) },
                          { rotulo: "Diferença", valor: fmt(pm.titulos - pm.previsto) },
                        ]
                      : []),
                  ]}
                />
              )}
            </FaixaDetalhe>
          </div>
        )}
      </aside>
    </div>
  );
}

function Saldos({ chave }: { chave: string }) {
  const { data, error, isLoading } = useSWR<{ linhas: Posicao[] }>(chave, apiFetch);
  if (error) return <Erro erro={error} />;
  if (isLoading || !data) return <Carregando />;
  if (!data.linhas.length) return <Vazio>Ainda sem posição de saldos e limites.</Vazio>;
  return (
    <div className="rolagem-x overflow-auto">
      <table className="w-full min-w-[720px]">
        <thead className={cabeca}>
          <tr>
            <th className={th}>Posição de</th>
            <th className={th}>Matrícula</th>
            <th className={th}>Item</th>
            <th className={cn(th, "text-right")}>Valor</th>
          </tr>
        </thead>
        <tbody>
          {data.linhas.map((p, i) => (
            <LinhaTabela key={p.id} indice={i} className="align-top">
              <td className={cn(td, "font-display tabular-nums")}>{dataBr(p.data_referencia)}</td>
              <td className={cn(td, "font-display")}>{p.matricula}</td>
              <td className={td}>
                {p.produto && <div className="font-semibold text-ink">{p.produto}</div>}
                {/* saldo da raiz traz só { campo }; item de lista mostra os campos */}
                {!("campo" in p.dados) && <CamposBrutos dados={p.dados} />}
              </td>
              <td className={cn(td, num)}>{fmt(p.valor)}</td>
            </LinhaTabela>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ESTADO_COLETA: Record<string, EstadoEtapa> = {
  concluida: "feito",
  falha: "erro",
  em_andamento: "atual",
};

function Coletas({ chave, contas }: { chave: string; contas: ContaComSaldo[] }) {
  const { data, error } = useSWR<{ coletas: Coleta[] }>(chave, apiFetch);
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="rolagem-x overflow-auto rounded-xl border border-[var(--sup-linha)] bg-surface">
        <table className="w-full min-w-[760px]">
          <thead className={cabeca}>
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
            {contas.map((c, i) => (
              <LinhaTabela key={c.matricula} indice={i}>
                <td className={cn(td, "font-display text-ink")}>
                  {c.matricula}
                  {c.titular ? (
                    <span className="ml-1 font-sans text-ink-3">· {c.titular}</span>
                  ) : null}
                </td>
                <td className={td}>{c.ativa ? "Ligada" : "Pausada"}</td>
                <td className={cn(td, "font-display tabular-nums")}>
                  {dataHora(c.ultima_concluida_em ?? c.ultima_iniciada_em)}
                </td>
                <td className={td}>
                  <SeloSituacao s={c} />
                </td>
                <td className={cn(td, "texto-micro")}>
                  {Object.keys(c.ultima_erros_por_tipo ?? {}).join(", ") || "—"}
                </td>
                <td className={cn(td, "texto-micro")}>
                  {Object.entries(c.ultima_resumo?.novos ?? {})
                    .map(([k, v]) => `${v} ${k}`)
                    .join(", ") || "—"}
                </td>
              </LinhaTabela>
            ))}
          </tbody>
        </table>
      </div>
      <p className="texto-micro text-ink-3">
        Cadastro, senha, pausa e teste de acesso ficam em{" "}
        <Link to="/ajustes" className="text-accent-ink underline">
          Ajustes › Contas CAPAL
        </Link>
        .
      </p>
      <Cartao titulo="Últimas 30 execuções">
        <Erro erro={error} />
        {!data?.coletas.length ? (
          <Vazio>Nenhuma coleta recebida ainda.</Vazio>
        ) : (
          <div className="p-4 [&_.selo]:capitalize">
            <LinhaDoTempo
              rotulo="Últimas execuções do coletor"
              marcos={data.coletas.map((k) => {
                const novos =
                  Object.entries(k.resumo?.novos ?? {})
                    .map(([t, v]) => `${v} ${t}`)
                    .join(", ") || "—";
                const mensagem =
                  k.erro ?? (Object.values(k.erros_por_tipo ?? {}).join(" · ") || "—");
                return {
                  id: k.id,
                  titulo: `${dataHora(k.iniciada_em)} · ${k.matricula}`,
                  estado: ESTADO_COLETA[k.status] ?? "pendente",
                  selo: {
                    texto: k.status.replace("_", " "),
                    tom: TOM_COLETA[k.status] ?? "neutro",
                  },
                  conteudo: (
                    <dl className="grid gap-x-4 gap-y-0.5 texto-mini sm:grid-cols-[auto_minmax(0,1fr)]">
                      <dt className="text-ink-3">Gravado</dt>
                      <dd className="text-ink-2">{novos}</dd>
                      <dt className="text-ink-3">Mensagem</dt>
                      <dd className="max-w-[560px] text-ink-2">{mensagem}</dd>
                    </dl>
                  ),
                };
              })}
            />
          </div>
        )}
      </Cartao>
    </div>
  );
}
