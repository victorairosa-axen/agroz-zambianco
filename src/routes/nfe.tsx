// Gestão de NF-e recebidas — notas capturadas na SEFAZ (distribuição DFe)
// pelos certificados digitais da família Zambianco, com filtros, totais e
// acompanhamento de manifestação (ciência/confirmação) por nota.

import { useMemo, useState, type Ref } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import useSWR from "swr";
import { abaDaBusca, abaValida } from "@/components/layout/abaNaUrl";
import { toast } from "sonner";
import { AnimatePresence, motion } from "motion/react";
import { apiFetch } from "@/lib/api";
import { NfeNota, NfeCertificado, NfeStatusCaptura, NfeSincronizacao } from "@/types";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FileText,
  ShieldCheck,
  Copy,
  AlertCircle,
  Landmark,
  FileX2,
  Files,
  RefreshCw,
  ChevronRight,
  Search,
  History,
} from "lucide-react";
import {
  BarraProgresso,
  BarraSelecao,
  EXPO,
  EsqueletoTabela,
  ITEM_LISTA,
  KpiCartao,
  LinhaDoTempo,
  ListaAnimada,
  MOLA,
  MOLA_SUAVE,
  Pilulas,
  SAIDA,
  Selo,
  Superficie,
  type MarcoLinhaDoTempo,
  type Tom,
} from "@/visual";

export const Route = createFileRoute("/nfe")({
  validateSearch: abaDaBusca,
  component: NfePage,
});

const ABAS = ["notas", "certificados"] as const;

const TODOS = "__todos__";

const SITUACAO_SELO: Record<string, { label: string; tom: Tom }> = {
  "1": { label: "Autorizada", tom: "ok" },
  "2": { label: "Denegada", tom: "warn" },
  "3": { label: "Cancelada", tom: "error" },
};

/** Filtro de situação: as mesmas duas opções do seletor de antes, agora em pílulas. */
const OPCOES_SITUACAO = [
  { id: TODOS, rotulo: "Todas" },
  { id: "1", rotulo: "Autorizadas" },
  { id: "3", rotulo: "Canceladas" },
] as const;

/** Só as primeiras linhas animam; o resto da lista entra sem movimento. */
const LINHAS_ANIMADAS = 30;

/** Colunas da lista de notas no computador (cabeçalho e linhas usam a mesma grade). */
const GRADE_NOTAS =
  "md:grid-cols-[20px_88px_minmax(0,1.5fr)_minmax(0,1fr)_120px_112px_120px_176px]";

/** Quanto tempo faz — o painel de captura precisa de "há 2 h", não de data cheia. */
function haQuanto(iso: string | null): string {
  if (!iso) return "nunca";
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "há 1 dia" : `há ${d} dias`;
}

/** Uma varredura por dia é o mínimo para a captura ser considerada em dia. */
const LIMITE_ATRASO_H = 24;

function situacaoCaptura(c: NfeStatusCaptura): {
  label: string;
  tom: Tom;
  dica?: string | undefined;
} {
  if (c.ultimo_status === "erro") {
    return {
      label: "Erro",
      tom: "error",
      dica: c.ultimo_detalhe ?? undefined,
    };
  }
  if (!c.ultima_sincronizacao) {
    return {
      label: "Aguardando coletor",
      tom: "neutro",
      dica: "Nenhuma varredura enviada por este certificado ainda",
    };
  }
  const horas = (Date.now() - new Date(c.ultima_sincronizacao).getTime()) / 3600000;
  return horas <= LIMITE_ATRASO_H
    ? { label: "Em dia", tom: "ok" }
    : {
        label: "Atrasada",
        tom: "warn",
        dica: `Última varredura ${haQuanto(c.ultima_sincronizacao)}`,
      };
}

/** Documento do titular parcialmente oculto — a tela identifica sem expor o número. */
function mascararDoc(doc: string | null, tipo: "CNPJ" | "CPF"): string {
  if (!doc) return "—";
  return tipo === "CNPJ"
    ? doc.replace(/^(\d{2})(\d{3})\d{6}(\d{4})(\d{2})$/, "$1.$2.***/$3-$4")
    : doc.replace(/^(\d{3})\d{6}(\d{2})$/, "$1.***.***-$2");
}

function manifestacao(n: NfeNota): { label: string; tom: Tom } {
  return n.confirmacao_protocolo
    ? { label: "Confirmada", tom: "ok" }
    : n.ciencia_protocolo
      ? { label: "Ciência", tom: "info" }
      : { label: "Pendente", tom: "neutro" };
}

const dataHora = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

const TH = "py-2.5 px-4 font-semibold";

function NfePage() {
  const navigate = useNavigate({ from: Route.fullPath });
  const aba = abaValida(Route.useSearch().aba, ABAS, "notas");
  const [certificado, setCertificado] = useState(TODOS);
  const [situacao, setSituacao] = useState(TODOS);
  const [busca, setBusca] = useState("");
  const [abertas, setAbertas] = useState<Record<string, boolean>>({});

  const params = new URLSearchParams();
  if (certificado !== TODOS) params.set("certificado", certificado);
  if (situacao !== TODOS) params.set("situacao", situacao);
  const qs = params.toString() ? `?${params.toString()}` : "";

  const { data: notas, isLoading, error } = useSWR<NfeNota[]>(`/nfe${qs}`, apiFetch);
  const { data: certs } = useSWR<NfeCertificado[]>("/nfe/certificados", apiFetch);
  // a rota já devolve as últimas execuções junto; só passam a ser lidas aqui
  const { data: statusCaptura } = useSWR<{
    captura: NfeStatusCaptura[];
    execucoes?: NfeSincronizacao[] | undefined;
  }>("/nfe/status", apiFetch, {
    refreshInterval: 60_000,
  });

  // Busca por emitente/chave aplicada localmente (a lista completa já está carregada)
  const filtradas = useMemo(() => {
    if (!notas) return [];
    const q = busca.trim().toLowerCase();
    if (!q) return notas;
    return notas.filter(
      (n) => (n.emitente_nome ?? "").toLowerCase().includes(q) || n.chave.includes(q),
    );
  }, [notas, busca]);

  const kpis = useMemo(() => {
    const autorizadas = filtradas.filter((n) => n.situacao === "1");
    const canceladas = filtradas.filter((n) => n.situacao === "3");
    return {
      total: filtradas.length,
      valorAutorizadas: autorizadas.reduce((s, n) => s + (n.valor ?? 0), 0),
      canceladas: canceladas.length,
      valorCanceladas: canceladas.reduce((s, n) => s + (n.valor ?? 0), 0),
    };
  }, [filtradas]);

  // a view já traz uma linha por certificado; enquanto ela não chega, a lista de
  // certificados serve de esqueleto para a tabela não piscar vazia
  const linhasCaptura = useMemo<NfeStatusCaptura[]>(() => {
    if (statusCaptura?.captura) return statusCaptura.captura;
    return (certs ?? []).map((c) => ({
      certificado: c.arquivo,
      nome: c.nome,
      uf: c.uf,
      ativo: c.ativo,
      documento: c.cnpj ?? c.cpf,
      tipo_documento: c.cnpj ? "CNPJ" : "CPF",
      ult_nsu: c.ult_nsu,
      nsu_atualizado_em: c.nsu_atualizado_em,
      notas: 0,
      ultima_nota: null,
      ultima_sincronizacao: null,
      ultimo_status: null,
      ultimo_detalhe: null,
      ultimas_notas_novas: null,
    }));
  }, [statusCaptura, certs]);

  const emDia = useMemo(() => {
    if (!statusCaptura?.captura) return null;
    return statusCaptura.captura.filter((c) => situacaoCaptura(c).label === "Em dia").length;
  }, [statusCaptura]);
  const totalCaptura = (statusCaptura?.captura ?? []).length;

  const nomeCert = (arquivo: string | null) =>
    arquivo ? (certs?.find((c) => c.arquivo === arquivo)?.nome ?? arquivo) : null;

  const marcos = useMemo<MarcoLinhaDoTempo[]>(
    () =>
      (statusCaptura?.execucoes ?? []).slice(0, 8).map((e): MarcoLinhaDoTempo => {
        const erro = e.status === "erro";
        const andamento = !erro && !e.concluida_em;
        return {
          id: e.id,
          titulo: `${dataHora(e.iniciada_em)} · ${
            e.certificado
              ? (certs?.find((c) => c.arquivo === e.certificado)?.nome ?? e.certificado)
              : "Todos os certificados"
          }`,
          estado: erro ? "erro" : andamento ? "atual" : "feito",
          selo: erro
            ? { texto: "Erro", tom: "error" }
            : andamento
              ? { texto: "Em andamento", tom: "info" }
              : e.notas_novas > 0
                ? { texto: `${e.notas_novas} nova(s)`, tom: "accent" }
                : { texto: "Sem notas novas", tom: "neutro" },
          conteudo: (
            <div className="space-y-1">
              <p className="texto-mini text-ink-2">
                {e.notas_recebidas} recebida(s) · origem {e.origem} ·{" "}
                {haQuanto(e.concluida_em ?? e.iniciada_em)}
              </p>
              {erro && e.detalhe ? <p className="campo-erro break-words">{e.detalhe}</p> : null}
            </div>
          ),
        };
      }),
    [statusCaptura, certs],
  );

  const copiarChave = async (chave: string) => {
    try {
      await navigator.clipboard.writeText(chave);
      toast.success("Chave de acesso copiada");
    } catch {
      toast.error("Não foi possível copiar a chave");
    }
  };

  const filtrosAtivos = [
    ...(busca.trim() ? [{ id: "busca", rotulo: `Busca: “${busca.trim()}”` }] : []),
    ...(certificado !== TODOS
      ? [{ id: "certificado", rotulo: `Certificado: ${nomeCert(certificado)}` }]
      : []),
    ...(situacao !== TODOS
      ? [
          {
            id: "situacao",
            rotulo: OPCOES_SITUACAO.find((o) => o.id === situacao)?.rotulo ?? situacao,
          },
        ]
      : []),
  ];
  const removerFiltro = (id: string) => {
    if (id === "busca") setBusca("");
    if (id === "certificado") setCertificado(TODOS);
    if (id === "situacao") setSituacao(TODOS);
  };

  const alternar = (chave: string) => setAbertas((a) => ({ ...a, [chave]: !a[chave] }));

  return (
    <div className="space-y-5 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-grid h-10 w-10 place-items-center rounded-2xl bg-accent-soft text-accent-ink">
            <FileText className="w-5 h-5" aria-hidden />
          </span>
          <div>
            <h2 className="font-display texto-subtitulo font-bold tracking-tight text-ink">
              Gestão de NF-e
            </h2>
            <p className="texto-pequeno text-ink-3">
              Notas recebidas na SEFAZ pelos certificados digitais
            </p>
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <KpiCartao
          rotulo="Notas no filtro"
          valor={kpis.total}
          formato="inteiro"
          icone={Files}
          carregando={isLoading}
          indice={0}
        />
        <KpiCartao
          rotulo="Valor autorizado"
          valor={kpis.valorAutorizadas}
          formato="moeda"
          icone={Landmark}
          carregando={isLoading}
          indice={1}
        />
        <KpiCartao
          rotulo="Canceladas"
          valor={kpis.canceladas}
          formato="inteiro"
          icone={FileX2}
          apoio={formatCurrency(kpis.valorCanceladas)}
          carregando={isLoading}
          indice={2}
        />
        <KpiCartao
          rotulo="Certificados"
          valor={certs ? certs.filter((c) => c.ativo).length : "—"}
          formato="inteiro"
          icone={ShieldCheck}
          apoio="ativos"
          indice={3}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-error bg-error-soft p-3 texto-mini font-medium text-error-strong"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden />
          {error instanceof Error ? error.message : "Não foi possível carregar as notas."}
        </div>
      )}

      <Tabs value={aba} onValueChange={(v) => void navigate({ search: { aba: v }, replace: true })}>
        <TabsList className="mb-1 w-full justify-start sm:w-fit max-lg:hidden">
          <TabsTrigger value="notas">
            <FileText className="w-3.5 h-3.5" aria-hidden /> Notas recebidas
          </TabsTrigger>
          <TabsTrigger value="certificados">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden /> Certificados
          </TabsTrigger>
        </TabsList>

        <TabsContent value="notas" className="space-y-3 outline-none">
          {/* filtros */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-4"
                aria-hidden
              />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar emitente ou chave de acesso..."
                aria-label="Buscar emitente ou chave de acesso"
                className="pl-9"
              />
            </div>
            <Select value={certificado} onValueChange={setCertificado}>
              <SelectTrigger className="w-full sm:w-64" aria-label="Certificado">
                <SelectValue placeholder="Certificado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}>Todos os certificados</SelectItem>
                {certs?.map((c) => (
                  <SelectItem key={c.arquivo} value={c.arquivo}>
                    {c.nome} — {c.arquivo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <BarraSelecao<string>
              rotulo="Situação"
              opcoes={OPCOES_SITUACAO}
              ativa={situacao}
              aoTrocar={setSituacao}
            />
          </div>
          {filtrosAtivos.length > 0 ? (
            <Pilulas
              rotulo="Filtros ativos"
              itens={filtrosAtivos}
              aoRemover={removerFiltro}
              aoLimpar={() => {
                setBusca("");
                setCertificado(TODOS);
                setSituacao(TODOS);
              }}
            />
          ) : null}

          {isLoading ? (
            <EsqueletoTabela linhas={4} colunas={7} rotulo="Carregando as notas" />
          ) : filtradas.length === 0 ? (
            <div className="sup sup--estatico vazio">
              <span className="vazio__icone" aria-hidden>
                <Files className="h-5 w-5" />
              </span>
              <p className="texto-corpo font-medium text-ink-2">
                Nenhuma nota encontrada com os filtros atuais.
              </p>
            </div>
          ) : (
            <div className="sup sup--estatico overflow-hidden">
              <div className="max-h-[72vh] overflow-auto">
                <div
                  aria-hidden
                  className={`sticky top-0 z-[1] hidden gap-x-3 bg-surface-sunk px-4 py-2.5 texto-micro font-semibold uppercase tracking-[.06em] text-ink-3 md:grid ${GRADE_NOTAS}`}
                >
                  <span />
                  <span>Emissão</span>
                  <span>Emitente</span>
                  <span>Certificado</span>
                  <span className="text-right">Valor</span>
                  <span className="text-center">Situação</span>
                  <span className="text-center">Manifestação</span>
                  <span>Chave de acesso</span>
                </div>
                <ListaAnimada como="ul" rotulo="Notas recebidas" className="texto-pequeno">
                  {filtradas.map((n, i) => (
                    <LinhaNota
                      key={n.chave}
                      nota={n}
                      certNome={nomeCert(n.certificado) ?? n.certificado}
                      aberta={!!abertas[n.chave]}
                      aoAlternar={() => alternar(n.chave)}
                      aoCopiar={() => copiarChave(n.chave)}
                      animada={i < LINHAS_ANIMADAS}
                    />
                  ))}
                </ListaAnimada>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="certificados" className="space-y-4 outline-none">
          {/* Captura automática: o coletor roda onde os certificados estão instalados
              (a SEFAZ exige mTLS) e empurra cada varredura para cá. */}
          <Superficie
            titulo="Captura automática da SEFAZ"
            subtitulo={
              emDia === null
                ? "Verificando o estado da captura…"
                : `${emDia} de ${totalCaptura} certificados com varredura nas últimas 24 h`
            }
            icone={<RefreshCw className="h-4 w-4" />}
            acoes={<Selo tom="neutro">Atualiza sozinho a cada minuto</Selo>}
            estatico
          >
            {emDia !== null && totalCaptura > 0 ? (
              <BarraProgresso
                valor={(emDia / totalCaptura) * 100}
                tom={emDia === totalCaptura ? "ok" : "warn"}
                rotulo={`${emDia} de ${totalCaptura} certificados em dia`}
              />
            ) : null}
          </Superficie>

          <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className="sup sup--estatico overflow-hidden">
              <div className="rolagem-x overflow-auto">
                <table className="w-full min-w-[900px] texto-pequeno text-left">
                  <thead className="bg-surface-sunk texto-micro uppercase tracking-[.06em] text-ink-3">
                    <tr>
                      <th className={TH}>Titular</th>
                      <th className={TH}>Documento</th>
                      <th className={`${TH} text-center`}>UF</th>
                      <th className={`${TH} text-right`}>Notas</th>
                      <th className={TH}>Último NSU</th>
                      <th className={TH}>Última varredura</th>
                      <th className={`${TH} text-center`}>Captura</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linhasCaptura.map((c) => {
                      const sit = situacaoCaptura(c);
                      return (
                        <tr
                          key={c.certificado}
                          className="tab-linha border-t border-[var(--sup-linha)]"
                        >
                          <td className="py-3 px-4 font-medium text-ink">
                            {c.nome}
                            <div className="tabular texto-micro text-ink-3">
                              {c.certificado}.pfx
                            </div>
                          </td>
                          <td className="py-3 px-4 tabular texto-mini">
                            <span className="texto-micro text-ink-3">{c.tipo_documento} </span>
                            {mascararDoc(c.documento, c.tipo_documento)}
                          </td>
                          <td className="py-3 px-4 text-center text-ink-3">{c.uf ?? "—"}</td>
                          <td className="py-3 px-4 text-right font-display tabular text-ink">
                            {c.notas}
                          </td>
                          <td className="py-3 px-4 tabular texto-mini">
                            {c.ult_nsu ?? "— sem consulta —"}
                          </td>
                          <td className="py-3 px-4 texto-mini">
                            {haQuanto(c.ultima_sincronizacao)}
                            {c.ultimas_notas_novas ? (
                              <span className="text-ink-3"> · {c.ultimas_notas_novas} nova(s)</span>
                            ) : null}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <Selo tom={sit.tom} title={sit.dica}>
                              {sit.label}
                            </Selo>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <Superficie
              titulo="Varreduras recentes"
              subtitulo="Cada envio do coletor, da mais nova para a mais antiga"
              icone={<History className="h-4 w-4" />}
              estatico
            >
              {!statusCaptura ? (
                <p className="texto-mini text-ink-3">Carregando as varreduras…</p>
              ) : marcos.length === 0 ? (
                <p className="texto-mini text-ink-3">Nenhuma varredura registrada ainda.</p>
              ) : (
                <LinhaDoTempo marcos={marcos} rotulo="Varreduras recentes da SEFAZ" />
              )}
            </Superficie>
          </div>
          <p className="texto-micro text-ink-3">
            As senhas dos certificados não ficam no sistema — permanecem apenas no coletor, que
            consulta a SEFAZ e envia o resultado para o sistema.
          </p>
        </TabsContent>
      </Tabs>
    </div>
  );
}

/**
 * Uma nota na lista: a linha abre os dados da nota logo abaixo (chave completa, NSU, protocolos).
 * Dentro da `ListaAnimada`, nota nova entra no topo e empurra as outras com mola.
 */
function LinhaNota({
  ref,
  nota: n,
  certNome,
  aberta,
  aoAlternar,
  aoCopiar,
  animada,
}: {
  /** O AnimatePresence (modo popLayout) mede o item pela ref quando ele sai. */
  ref?: Ref<HTMLLIElement> | undefined;
  nota: NfeNota;
  certNome: string;
  aberta: boolean;
  aoAlternar: () => void;
  aoCopiar: () => void;
  animada: boolean;
}) {
  const sit = SITUACAO_SELO[n.situacao] ?? SITUACAO_SELO["1"]!;
  const manif = manifestacao(n);
  const emissao = n.dh_emissao ? new Date(n.dh_emissao).toLocaleDateString("pt-BR") : "—";
  const valor = n.valor != null ? formatCurrency(n.valor) : "—";
  const idDetalhe = `nota-${n.chave}`;

  const conteudo = (
    <>
      <div className={`grid gap-x-3 px-4 md:items-center ${GRADE_NOTAS}`}>
        <button
          type="button"
          onClick={aoAlternar}
          aria-expanded={aberta}
          aria-controls={idDetalhe}
          aria-label={`${aberta ? "Fechar" : "Abrir"} os dados da nota de ${n.emitente_nome ?? "emitente sem nome"}, ${valor}`}
          className="grid w-full grid-cols-[20px_minmax(0,1fr)] items-start gap-x-3 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:col-span-7 md:grid-cols-subgrid md:items-center md:py-2.5"
        >
          <motion.span
            className="mt-0.5 inline-grid h-5 w-5 place-items-center text-ink-3 md:mt-0"
            animate={{ rotate: aberta ? 90 : 0 }}
            transition={MOLA}
            aria-hidden
          >
            <ChevronRight className="h-4 w-4" />
          </motion.span>

          {/* celular: resumo em duas linhas */}
          <span className="min-w-0 space-y-1.5 md:hidden">
            <span className="flex items-baseline justify-between gap-2">
              <span className="truncate font-medium text-ink">{n.emitente_nome ?? "—"}</span>
              <span className="shrink-0 font-display tabular font-semibold text-ink">{valor}</span>
            </span>
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="tabular texto-micro text-ink-3">{emissao}</span>
              <Selo tom={sit.tom}>{sit.label}</Selo>
              <Selo tom={manif.tom}>{manif.label}</Selo>
            </span>
          </span>

          {/* computador: uma célula por coluna */}
          <span className="hidden tabular texto-mini text-ink-3 md:block">{emissao}</span>
          <span className="hidden truncate font-medium text-ink md:block">
            {n.emitente_nome ?? "—"}
          </span>
          <span className="hidden truncate texto-mini text-ink-3 md:block">{certNome}</span>
          <span className="hidden text-right font-display tabular font-semibold text-ink md:block">
            {valor}
          </span>
          <span className="hidden justify-center md:flex">
            <Selo tom={sit.tom}>{sit.label}</Selo>
          </span>
          <span className="hidden justify-center md:flex">
            <Selo tom={manif.tom}>{manif.label}</Selo>
          </span>
        </button>
        <div className="hidden items-center gap-1 md:flex">
          <span className="tabular texto-micro text-ink-3">
            {n.chave.slice(0, 6)}…{n.chave.slice(-8)}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={aoCopiar}
            title="Copiar chave completa"
            aria-label="Copiar chave completa"
          >
            <Copy className="w-3 h-3" />
          </Button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {aberta ? (
          <motion.div
            key="detalhe"
            id={idDetalhe}
            className="overflow-hidden"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1, transition: { ...MOLA_SUAVE, opacity: EXPO } }}
            exit={{ height: 0, opacity: 0, transition: SAIDA }}
          >
            <dl className="mx-4 mb-3 grid gap-x-6 gap-y-3 rounded-xl bg-surface-sunk p-3.5 texto-mini sm:grid-cols-2 lg:grid-cols-3 md:ml-[42px]">
              <div className="min-w-0 sm:col-span-2 lg:col-span-3">
                <dt className="texto-micro font-semibold uppercase tracking-[.06em] text-ink-3">
                  Chave de acesso
                </dt>
                <dd className="mt-0.5 flex items-center gap-2">
                  <span className="break-all tabular text-ink">{n.chave}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 shrink-0 gap-1.5 px-2"
                    onClick={aoCopiar}
                  >
                    <Copy className="h-3 w-3" aria-hidden /> Copiar
                  </Button>
                </dd>
              </div>
              <Dado rotulo="NSU" valor={n.nsu} />
              <Dado rotulo="Certificado" valor={certNome} />
              <Dado rotulo="Capturada em" valor={dataHora(n.criado_em)} />
              <Dado
                rotulo="Ciência da operação"
                valor={
                  n.ciencia_protocolo
                    ? `Protocolo ${n.ciencia_protocolo} · ${dataHora(n.ciencia_data)}`
                    : "Sem ciência registrada"
                }
              />
              <Dado
                rotulo="Confirmação da operação"
                valor={
                  n.confirmacao_protocolo
                    ? `Protocolo ${n.confirmacao_protocolo} · ${dataHora(n.confirmacao_data)}`
                    : "Sem confirmação registrada"
                }
              />
            </dl>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );

  const classe = "border-t border-[var(--sup-linha)] first:border-t-0 tab-linha";
  return animada ? (
    <motion.li ref={ref} {...ITEM_LISTA} className={classe}>
      {conteudo}
    </motion.li>
  ) : (
    <li ref={ref} className={classe}>
      {conteudo}
    </li>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="min-w-0">
      <dt className="texto-micro font-semibold uppercase tracking-[.06em] text-ink-3">{rotulo}</dt>
      <dd className="mt-0.5 break-words text-ink-2">{valor}</dd>
    </div>
  );
}
