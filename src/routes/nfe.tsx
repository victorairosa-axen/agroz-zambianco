// Gestão de NF-e recebidas — notas capturadas na SEFAZ (distribuição DFe)
// pelos certificados digitais da família Zambianco, com filtros, totais e
// acompanhamento de manifestação (ciência/confirmação) por nota.

import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import useSWR from "swr";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { NfeNota, NfeCertificado, NfeStatusCaptura } from "@/types";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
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
} from "lucide-react";

export const Route = createFileRoute("/nfe")({
  component: NfePage,
});

const TODOS = "__todos__";

const SITUACAO_BADGE: Record<string, { label: string; classe: string }> = {
  "1": { label: "Autorizada", classe: "text-agro-green bg-agro-green/10" },
  "2": { label: "Denegada", classe: "text-agro-amber bg-agro-amber/10" },
  "3": { label: "Cancelada", classe: "text-destructive bg-destructive/10" },
};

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
  classe: string;
  dica?: string | undefined;
} {
  if (c.ultimo_status === "erro") {
    return {
      label: "Erro",
      classe: "text-destructive bg-destructive/10",
      dica: c.ultimo_detalhe ?? undefined,
    };
  }
  if (!c.ultima_sincronizacao) {
    return {
      label: "Aguardando coletor",
      classe: "text-muted-foreground bg-muted",
      dica: "Nenhuma varredura enviada por este certificado ainda",
    };
  }
  const horas = (Date.now() - new Date(c.ultima_sincronizacao).getTime()) / 3600000;
  return horas <= LIMITE_ATRASO_H
    ? { label: "Em dia", classe: "text-agro-green bg-agro-green/10" }
    : {
        label: "Atrasada",
        classe: "text-agro-amber bg-agro-amber/10",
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

function NfePage() {
  const [certificado, setCertificado] = useState(TODOS);
  const [situacao, setSituacao] = useState(TODOS);
  const [busca, setBusca] = useState("");

  const params = new URLSearchParams();
  if (certificado !== TODOS) params.set("certificado", certificado);
  if (situacao !== TODOS) params.set("situacao", situacao);
  const qs = params.toString() ? `?${params.toString()}` : "";

  const { data: notas, isLoading, error } = useSWR<NfeNota[]>(`/nfe${qs}`, apiFetch);
  const { data: certs } = useSWR<NfeCertificado[]>("/nfe/certificados", apiFetch);
  const { data: statusCaptura } = useSWR<{ captura: NfeStatusCaptura[] }>("/nfe/status", apiFetch, {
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

  const copiarChave = async (chave: string) => {
    try {
      await navigator.clipboard.writeText(chave);
      toast.success("Chave de acesso copiada");
    } catch {
      toast.error("Não foi possível copiar a chave");
    }
  };

  return (
    <div className="space-y-6 pb-12 flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-sidebar-primary/10 flex items-center justify-center">
            <FileText className="w-5 h-5 text-sidebar-primary" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground tracking-wide uppercase">
              Gestão de NF-e
            </h2>
            <p className="text-xs text-muted-foreground font-medium">
              Notas recebidas na SEFAZ pelos certificados digitais
            </p>
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {[
          { icone: Files, label: "Notas no filtro", valor: String(kpis.total) },
          {
            icone: Landmark,
            label: "Valor autorizado",
            valor: formatCurrency(kpis.valorAutorizadas),
          },
          {
            icone: FileX2,
            label: "Canceladas",
            valor: `${kpis.canceladas} · ${formatCurrency(kpis.valorCanceladas)}`,
          },
          {
            icone: ShieldCheck,
            label: "Certificados",
            valor: String(certs?.filter((c) => c.ativo).length ?? "—"),
          },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-2 text-[10px] uppercase font-bold text-muted-foreground">
              <k.icone className="w-3.5 h-3.5" /> {k.label}
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-foreground">{k.valor}</div>
          </div>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error instanceof Error ? error.message : "Não foi possível carregar as notas."}
        </div>
      )}

      <Tabs defaultValue="notas" className="flex-1 flex flex-col min-h-0">
        <TabsList className="grid w-full sm:w-fit grid-cols-2 mb-4">
          <TabsTrigger value="notas" className="gap-2 uppercase font-bold text-[10px] px-8 py-2.5">
            <FileText className="w-3.5 h-3.5" /> Notas Recebidas
          </TabsTrigger>
          <TabsTrigger
            value="certificados"
            className="gap-2 uppercase font-bold text-[10px] px-8 py-2.5"
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Certificados
          </TabsTrigger>
        </TabsList>

        <TabsContent value="notas" className="flex-1 min-h-0 mt-0 outline-none flex flex-col gap-4">
          {/* filtros */}
          <div className="flex flex-wrap items-center gap-3">
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar emitente ou chave de acesso..."
              className="w-full sm:w-72"
            />
            <Select value={certificado} onValueChange={setCertificado}>
              <SelectTrigger className="w-full sm:w-64">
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
            <Select value={situacao} onValueChange={setSituacao}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue placeholder="Situação" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}>Todas as situações</SelectItem>
                <SelectItem value="1">Autorizadas</SelectItem>
                <SelectItem value="3">Canceladas</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="rolagem-x flex-1 min-h-0 overflow-auto rounded-xl border border-border bg-card">
            {isLoading ? (
              <div className="p-4 space-y-4">
                <Skeleton className="w-full h-12" />
                <Skeleton className="w-full h-12" />
                <Skeleton className="w-full h-12" />
              </div>
            ) : filtradas.length === 0 ? (
              <div className="p-12 text-center text-muted-foreground text-sm font-medium">
                Nenhuma nota encontrada com os filtros atuais.
              </div>
            ) : (
              <table className="w-full min-w-[880px] text-sm text-left">
                <thead className="text-xs uppercase tracking-wide text-muted-foreground bg-muted sticky top-0">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Emissão</th>
                    <th className="py-3 px-4 font-semibold">Emitente</th>
                    <th className="py-3 px-4 font-semibold">Certificado</th>
                    <th className="py-3 px-4 font-semibold text-right">Valor</th>
                    <th className="py-3 px-4 font-semibold text-center">Situação</th>
                    <th className="py-3 px-4 font-semibold text-center">Manifestação</th>
                    <th className="py-3 px-4 font-semibold">Chave de acesso</th>
                  </tr>
                </thead>
                <tbody>
                  {filtradas.map((n) => {
                    const badge = SITUACAO_BADGE[n.situacao] ?? SITUACAO_BADGE["1"]!;
                    const manif = n.confirmacao_protocolo
                      ? { label: "Confirmada", classe: "text-agro-green bg-agro-green/10" }
                      : n.ciencia_protocolo
                        ? { label: "Ciência", classe: "text-agro-blue bg-agro-blue/10" }
                        : { label: "Pendente", classe: "text-muted-foreground bg-muted" };
                    const certNome =
                      certs?.find((c) => c.arquivo === n.certificado)?.nome ?? n.certificado;
                    return (
                      <tr
                        key={n.chave}
                        className="border-b border-border hover:bg-muted/30 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                          {n.dh_emissao ? new Date(n.dh_emissao).toLocaleDateString("pt-BR") : "—"}
                        </td>
                        <td className="py-3 px-4 font-medium text-foreground max-w-[260px] truncate">
                          {n.emitente_nome ?? "—"}
                        </td>
                        <td className="py-3 px-4 text-muted-foreground text-xs">{certNome}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold whitespace-nowrap">
                          {n.valor != null ? formatCurrency(n.valor) : "—"}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${badge.classe}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${manif.classe}`}
                          >
                            {manif.label}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1">
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {n.chave.slice(0, 6)}…{n.chave.slice(-8)}
                            </span>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6"
                              onClick={() => copiarChave(n.chave)}
                              title="Copiar chave completa"
                            >
                              <Copy className="w-3 h-3" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </TabsContent>

        <TabsContent value="certificados" className="flex-1 min-h-0 mt-0 outline-none">
          {/* Captura automática: o coletor roda onde os certificados estão instalados
              (a SEFAZ exige mTLS) e empurra cada varredura para cá. */}
          <div className="mb-4 rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4 text-sidebar-primary" />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                    Captura automática da SEFAZ
                  </div>
                  <div className="text-sm font-medium text-foreground">
                    {emDia === null
                      ? "Verificando o estado da captura…"
                      : `${emDia} de ${(statusCaptura?.captura ?? []).length} certificados com varredura nas últimas 24 h`}
                  </div>
                </div>
              </div>
              <span className="text-[11px] text-muted-foreground">
                Atualiza sozinho a cada minuto
              </span>
            </div>
          </div>

          <div className="rolagem-x rounded-xl border border-border bg-card overflow-auto">
            <table className="w-full min-w-[980px] text-sm text-left">
              <thead className="text-xs uppercase tracking-wide text-muted-foreground bg-muted">
                <tr>
                  <th className="py-3 px-4 font-semibold">Titular</th>
                  <th className="py-3 px-4 font-semibold">Documento</th>
                  <th className="py-3 px-4 font-semibold text-center">UF</th>
                  <th className="py-3 px-4 font-semibold text-right">Notas</th>
                  <th className="py-3 px-4 font-semibold">Último NSU</th>
                  <th className="py-3 px-4 font-semibold">Última varredura</th>
                  <th className="py-3 px-4 font-semibold text-center">Captura</th>
                </tr>
              </thead>
              <tbody>
                {linhasCaptura.map((c) => {
                  const sit = situacaoCaptura(c);
                  return (
                    <tr key={c.certificado} className="border-b border-border">
                      <td className="py-3 px-4 font-medium text-foreground">
                        {c.nome}
                        <div className="font-mono text-[10px] text-muted-foreground">
                          {c.certificado}.pfx
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">
                        <span className="text-[10px] text-muted-foreground">
                          {c.tipo_documento}{" "}
                        </span>
                        {mascararDoc(c.documento, c.tipo_documento)}
                      </td>
                      <td className="py-3 px-4 text-center text-muted-foreground">{c.uf ?? "—"}</td>
                      <td className="py-3 px-4 text-right font-mono">{c.notas}</td>
                      <td className="py-3 px-4 font-mono text-xs">
                        {c.ult_nsu ?? "— sem consulta —"}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {haQuanto(c.ultima_sincronizacao)}
                        {c.ultimas_notas_novas ? (
                          <span className="text-muted-foreground">
                            {" "}
                            · {c.ultimas_notas_novas} nova(s)
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          title={sit.dica}
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${sit.classe}`}
                        >
                          {sit.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            As senhas dos certificados não ficam no sistema — permanecem apenas no coletor, que
            consulta a SEFAZ e envia o resultado para o sistema.
          </p>
        </TabsContent>
      </Tabs>
    </div>
  );
}
