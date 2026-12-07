// Assistente de importação em 5 etapas, usado pelo Financeiro e pela Produção.
// Cada módulo informa o contexto (conta, safra, ano); os tipos de dado, as
// validações e a gravação ficam em /api/importacao/*.

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, CircleAlert, FileUp } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { MOLA, MOLA_SUAVE, SAIDA, Selo, type Tom } from "@/visual";
import { lerArquivo, type ArquivoLido } from "@/lib/importacao/leitura";
import { contasDestinoImportacao } from "@/lib/capal/fluxo";
import {
  mapearColunas,
  tipoPorId,
  tiposDoModulo,
  type ContextoImportacao,
  type LinhaEnviada,
  type LinhaValidada,
  type Modulo,
  type ResultadoImportacao,
  type ResumoValidacao,
  type StatusLinha,
} from "@/lib/importacao/tipos";

interface Props {
  modulo: Modulo;
  contas?: { id: string; nome: string }[];
  safras?: { id: string; codigo: string }[];
  safraInicial?: string | undefined;
  anoInicial?: number;
  onConcluido?: () => void;
  /** arquivo já escolhido em outro ponto da tela: abre direto nele */
  arquivoInicial?: File | null;
}

interface ConfigAba {
  incluir: boolean;
  tipo: string;
  mapa: Record<string, string>;
}
interface Validacao {
  destino: string;
  resumo: ResumoValidacao;
  linhas: LinhaValidada[];
}

const ETAPAS = ["Arquivo", "Identificação", "Validação", "Confirmação", "Resultado"];
const STATUS: Record<StatusLinha, { rotulo: string; tom: Tom }> = {
  novo: { rotulo: "Novo", tom: "ok" },
  revisao: { rotulo: "Importa, revisar", tom: "warn" },
  existente: { rotulo: "Já existe", tom: "neutro" },
  duplicado: { rotulo: "Duplicado no arquivo", tom: "neutro" },
  invalido: { rotulo: "Inválido", tom: "error" },
};
const COR_PONTO: Record<"neutro" | "ok" | "warn" | "error", string> = {
  neutro: "bg-ink-4",
  ok: "bg-ok",
  warn: "bg-warn",
  error: "bg-error",
};

const tamanho = (b: number) =>
  b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
const chaveLinha = (aba: string | undefined, linha: number) => `${aba ?? ""}#${linha}`;
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

function baixarCsv(nome: string, linhas: string[][]) {
  const conteudo = linhas
    .map((l) => l.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";"))
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + conteudo], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

export function AssistenteImportacao({
  modulo,
  contas: contasRecebidas,
  safras = [],
  safraInicial,
  anoInicial,
  onConcluido,
  arquivoInicial,
}: Props) {
  // R38: conta CAPAL nunca é destino de extrato importado à mão (só o coletor grava nela)
  const contas = useMemo(() => contasDestinoImportacao(contasRecebidas ?? []), [contasRecebidas]);
  const tipos = tiposDoModulo(modulo);
  const inputRef = useRef<HTMLInputElement>(null);
  const [etapa, setEtapa] = useState(1);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [selecionadoEm, setSelecionadoEm] = useState<Date | null>(null);
  const [lido, setLido] = useState<ArquivoLido | null>(null);
  const [erroLeitura, setErroLeitura] = useState<string | null>(null);
  const [config, setConfig] = useState<Record<string, ConfigAba>>({});
  const [matriculas, setMatriculas] = useState<string[]>([]);
  const [matricula, setMatricula] = useState("");
  const [conta, setConta] = useState(contas[0]?.id ?? "");
  const [safra, setSafra] = useState(safraInicial ?? "");
  const [ano, setAno] = useState(anoInicial ?? new Date().getFullYear());
  const [validacoes, setValidacoes] = useState<Record<string, Validacao | { erro: string }>>({});
  const [excluidas, setExcluidas] = useState<Record<string, string>>({});
  const [justLote, setJustLote] = useState("");
  const [filtro, setFiltro] = useState<StatusLinha | "todos">("todos");
  const [abaVista, setAbaVista] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [resultados, setResultados] = useState<
    Record<string, ResultadoImportacao | { erro: string }>
  >({});
  const chaves = useRef<Record<string, string>>({});
  // só visual: sentido da troca de etapa (avançar desliza para a esquerda) e realce ao arrastar
  const [passo, setPasso] = useState({ etapa, dir: 1 });
  if (passo.etapa !== etapa) setPasso({ etapa, dir: etapa > passo.etapa ? 1 : -1 });
  const [arrastando, setArrastando] = useState(false);

  useEffect(() => {
    apiFetch<string[]>("/importacao/matriculas")
      .then(setMatriculas)
      .catch(() => setMatriculas([]));
  }, []);
  useEffect(() => {
    if (!safra && safraInicial) setSafra(safraInicial);
  }, [safraInicial, safra]);
  useEffect(() => {
    if (!conta && contas[0]) setConta(contas[0].id);
  }, [contas, conta]);

  useEffect(() => {
    if (arquivoInicial) escolher(arquivoInicial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arquivoInicial]);

  function reiniciar() {
    setEtapa(1);
    setArquivo(null);
    setLido(null);
    setConfig({});
    setValidacoes({});
    setExcluidas({});
    setResultados({});
    setErroLeitura(null);
    chaves.current = {};
  }

  function escolher(f: File) {
    reiniciar();
    setArquivo(f);
    setSelecionadoEm(new Date());
  }

  async function analisar() {
    if (!arquivo) return;
    setOcupado(true);
    setErroLeitura(null);
    try {
      const r = await lerArquivo(arquivo, modulo);
      setLido(r);
      const cfg: Record<string, ConfigAba> = {};
      for (const a of r.abas) {
        const t = a.tipoDetectado ? tipoPorId(a.tipoDetectado)! : null;
        cfg[a.nome] = {
          incluir: !!t && a.linhas.length > 0 && t.suportado,
          tipo: t?.id ?? "",
          mapa: t ? mapearColunas(a.cabecalhos, t) : {},
        };
      }
      setConfig(cfg);
      setAbaVista(r.abas.find((a) => cfg[a.nome]!.incluir)?.nome ?? r.abas[0]?.nome ?? "");
      // matrícula: coluna com valor único ou nome do arquivo
      const encontradas = new Set<string>();
      for (const a of r.abas) {
        const col = Object.entries(cfg[a.nome]!.mapa).find(([, c]) => c === "matricula")?.[0];
        const i = col ? a.cabecalhos.indexOf(col) : -1;
        if (i >= 0)
          for (const l of a.linhas)
            if (l.valores[i] != null) encontradas.add(String(l.valores[i]).trim());
      }
      const candidata =
        encontradas.size === 1
          ? [...encontradas][0]!
          : matriculas.find((m) => arquivo.name.toUpperCase().includes(m.toUpperCase()));
      if (candidata && matriculas.includes(candidata)) setMatricula(candidata);
      else setMatricula("");
      setEtapa(2);
    } catch (e) {
      setErroLeitura((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const abasIncluidas = useMemo(
    () => (lido?.abas ?? []).filter((a) => config[a.nome]?.incluir),
    [lido, config],
  );
  const precisaMatricula = abasIncluidas.some((a) => tipoPorId(config[a.nome]!.tipo)?.usaMatricula);
  const precisaSafra = abasIncluidas.some((a) => tipoPorId(config[a.nome]!.tipo)?.usaSafra);
  const precisaConta = abasIncluidas.some((a) => tipoPorId(config[a.nome]!.tipo)?.usaConta);
  const precisaAno = abasIncluidas.some((a) => tipoPorId(config[a.nome]!.tipo)?.usaAno);

  const pendenciasIdent: string[] = [];
  if (lido && !abasIncluidas.length)
    pendenciasIdent.push("Selecione ao menos uma aba/conjunto de dados para importar");
  for (const a of abasIncluidas) {
    const t = tipoPorId(config[a.nome]!.tipo);
    if (!t) {
      pendenciasIdent.push(`Classifique o tipo de dado de "${a.nome}"`);
      continue;
    }
    if (!t.suportado) pendenciasIdent.push(`"${a.nome}": ${t.faltando}`);
    const mapeados = new Set(Object.values(config[a.nome]!.mapa));
    const largo = [
      "jan",
      "fev",
      "mar",
      "abr",
      "mai",
      "jun",
      "jul",
      "ago",
      "set",
      "out",
      "nov",
      "dez",
    ].some((m) => mapeados.has(m));
    for (const c of t.campos.filter((c) => c.obrigatorio))
      if (!mapeados.has(c.chave))
        pendenciasIdent.push(`"${a.nome}": associe uma coluna ao campo obrigatório ${c.rotulo}`);
    if (
      (t.id === "contas_pagar" || t.id === "contas_receber_capal") &&
      !largo &&
      !(mapeados.has("mes") && mapeados.has("valor"))
    )
      pendenciasIdent.push(`"${a.nome}": associe as colunas de meses (JAN…DEZ) ou Mês + Valor`);
    const dup = Object.values(config[a.nome]!.mapa).filter(
      (v, i, arr) => v && arr.indexOf(v) !== i,
    );
    if (dup.length)
      pendenciasIdent.push(`"${a.nome}": o campo ${dup[0]} está associado a mais de uma coluna`);
  }
  if (precisaMatricula && !matricula) pendenciasIdent.push("Selecione a matrícula autorizada");
  if (precisaSafra && !safra) pendenciasIdent.push("Selecione a safra de destino");

  function linhasDaAba(nome: string): LinhaEnviada[] {
    const a = lido!.abas.find((x) => x.nome === nome)!;
    const mapa = config[nome]!.mapa;
    const idx = Object.entries(mapa)
      .filter(([, c]) => c)
      .map(([h, c]) => [a.cabecalhos.indexOf(h), c] as const);
    return a.linhas.map((l) => {
      const dados: LinhaEnviada["dados"] = {};
      for (const [i, c] of idx) dados[c] = l.valores[i] ?? null;
      return { linha: l.linha, aba: lido!.formato === "xlsx" ? nome : undefined, dados };
    });
  }

  const contexto = (): ContextoImportacao => ({
    conta_id: conta || null,
    safra_id: safra || null,
    ano,
  });

  async function validarTudo() {
    setOcupado(true);
    const out: typeof validacoes = {};
    for (const a of abasIncluidas) {
      try {
        out[a.nome] = await apiFetch<Validacao>("/importacao/validar", {
          method: "POST",
          body: JSON.stringify({
            modulo,
            tipo: config[a.nome]!.tipo,
            matricula: matricula || null,
            contexto: contexto(),
            linhas: linhasDaAba(a.nome),
          }),
        });
      } catch (e) {
        out[a.nome] = { erro: (e as Error).message };
      }
    }
    setValidacoes(out);
    setExcluidas({});
    setAbaVista(abasIncluidas[0]?.nome ?? "");
    setOcupado(false);
    setEtapa(3);
  }

  const validasOk = Object.entries(validacoes).filter(
    (e): e is [string, Validacao] => !("erro" in e[1]),
  );
  const invalidasPendentes = validasOk.reduce(
    (s, [, v]) =>
      s +
      v.linhas.filter(
        (l) => l.status === "invalido" && !excluidas[chaveLinha(l.aba, l.linha)]?.trim(),
      ).length,
    0,
  );
  const exclSemJust = Object.values(excluidas).some((j) => !j.trim());
  const totais = validasOk.reduce(
    (t, [, v]) => {
      for (const l of v.linhas) {
        const ex = chaveLinha(l.aba, l.linha) in excluidas;
        if (ex) t.excluidos++;
        else if (l.status === "novo" || l.status === "revisao") t.importar++;
        else if (l.status === "existente" || l.status === "duplicado") t.ignorar++;
        else t.rejeitar++;
        if (!ex && l.status === "revisao") t.revisao++;
      }
      return t;
    },
    { importar: 0, ignorar: 0, rejeitar: 0, excluidos: 0, revisao: 0 },
  );

  async function confirmarImportacao() {
    if (ocupado) return;
    setOcupado(true);
    const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
    const token = data.session?.access_token;
    const out: typeof resultados = { ...resultados };
    for (const [nome, v] of validasOk) {
      if (
        "importacao_id" in (out[nome] ?? {}) &&
        (out[nome] as ResultadoImportacao).status === "concluida"
      )
        continue;
      chaves.current[nome] ??= uuid();
      try {
        out[nome] = await apiFetch<ResultadoImportacao>("/importacao/confirmar", {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: JSON.stringify({
            modulo,
            tipo: config[nome]!.tipo,
            matricula: matricula || null,
            contexto: contexto(),
            linhas: linhasDaAba(nome),
            chave_envio: chaves.current[nome],
            arquivo: {
              nome: arquivo!.name,
              formato: lido!.formato,
              tamanho: arquivo!.size,
              abas: lido!.formato === "xlsx" ? [nome] : [],
            },
            excluidas: v.linhas
              .filter((l) => chaveLinha(l.aba, l.linha) in excluidas)
              .map((l) => ({
                linha: l.linha,
                aba: l.aba,
                justificativa: excluidas[chaveLinha(l.aba, l.linha)],
              })),
          }),
        });
        // falhou no meio: o próximo envio usa chave nova (a deduplicação protege o que já entrou)
        if ((out[nome] as ResultadoImportacao).status === "falhou") delete chaves.current[nome];
      } catch (e) {
        out[nome] = { erro: (e as Error).message };
        delete chaves.current[nome];
      }
    }
    setResultados(out);
    setOcupado(false);
    setEtapa(5);
    onConcluido?.();
  }

  const resOk = Object.entries(resultados).filter(
    (e): e is [string, ResultadoImportacao] => "importacao_id" in e[1],
  );
  const houveFalha =
    Object.values(resultados).some((r) => "erro" in r && r.erro && !("importacao_id" in r)) ||
    resOk.some(([, r]) => r.status === "falhou");

  // ---------- renderização (redesign, onda 4: etapas com progresso e troca deslizando) ----------

  const sel =
    "h-9 rounded-lg border border-border bg-surface-sunk px-2.5 text-sm text-ink outline-none transition-[border-color,box-shadow] focus:border-accent focus:ring-[3px] focus:ring-accent-soft";
  const caixa = "rounded-xl border border-[var(--sup-linha)] bg-surface-sunk/70 p-3.5";
  const rotuloCampo = "text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3";
  const vista = validacoes[abaVista];
  const progresso = Math.round(((etapa - 1) / (ETAPAS.length - 1)) * 100);
  const giro = <span aria-hidden className="btn-giro" />;

  return (
    <div className="assist text-sm">
      {/* etapas: o número vira check quando passa; a barra cresce com mola */}
      <ol className="assist__etapas" aria-label="Etapas da importação">
        {ETAPAS.map((nome, i) => {
          const n = i + 1;
          const atual = n === etapa;
          const feita = n < etapa;
          return (
            <li
              key={nome}
              className={`assist__etapa${atual ? " is-atual" : ""}${feita ? " is-feita" : ""}`}
              aria-current={atual ? "step" : undefined}
            >
              <button type="button" disabled tabIndex={-1}>
                <span className="assist__num">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {feita ? (
                      <motion.span
                        key="ok"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0 }}
                        transition={MOLA}
                      >
                        <Check size={12} strokeWidth={3} aria-hidden />
                      </motion.span>
                    ) : (
                      <motion.span
                        key="n"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0 }}
                        transition={MOLA}
                      >
                        {n}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </span>
                <span className="assist__titulo">{nome}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="assist__compacto">
        Etapa {etapa} de {ETAPAS.length} · <strong>{ETAPAS[etapa - 1]}</strong>
      </p>
      <div
        className="trilho"
        style={{ height: 4 }}
        role="progressbar"
        aria-label="Progresso da importação"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progresso}
      >
        <motion.div
          className="trilho__barra"
          style={{ background: "var(--accent)" }}
          animate={{ width: `${progresso}%` }}
          transition={MOLA_SUAVE}
        />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={etapa}
          initial={{ opacity: 0, x: passo.dir * 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: passo.dir * -24 }}
          transition={MOLA}
        >
          {etapa === 1 && (
            <div className="space-y-4">
              <p className="text-ink-3">
                Selecione ou arraste um arquivo CSV, XLSX{modulo === "financeiro" ? " ou OFX" : ""}.
                Nada é gravado até a confirmação na etapa 4.
              </p>
              <input
                ref={inputRef}
                type="file"
                hidden
                accept={modulo === "financeiro" ? ".csv,.xlsx,.ofx,.txt" : ".csv,.xlsx"}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) escolher(f);
                  e.target.value = "";
                }}
              />
              <div
                role="button"
                tabIndex={0}
                onClick={() => inputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    inputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setArrastando(true);
                }}
                onDragLeave={() => setArrastando(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setArrastando(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) escolher(f);
                }}
                className={`group flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border-[1.5px] border-dashed px-5 py-8 text-center outline-none transition focus-visible:ring-[3px] focus-visible:ring-accent-soft ${
                  arrastando
                    ? "border-accent bg-accent-soft"
                    : "border-border-strong bg-surface-sunk hover:border-accent hover:bg-[rgba(61,122,79,.05)]"
                }`}
              >
                <span className="vazio__icone transition-transform group-hover:-translate-y-0.5">
                  <FileUp size={20} aria-hidden />
                </span>
                <span className="font-semibold text-ink">
                  {arquivo ? "Substituir arquivo" : "Arraste o arquivo aqui"}
                </span>
                <span className="text-xs text-ink-3">ou clique para selecionar</span>
              </div>
              <AnimatePresence initial={false}>
                {arquivo && (
                  <motion.dl
                    key={arquivo.name}
                    className={`${caixa} grid gap-x-4 gap-y-1.5 sm:grid-cols-2`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0, transition: MOLA }}
                    exit={{ opacity: 0, transition: SAIDA }}
                  >
                    {(
                      [
                        [
                          "Arquivo",
                          <b key="a" className="break-all text-ink">
                            {arquivo.name}
                          </b>,
                        ],
                        ["Formato", arquivo.name.split(".").pop()?.toUpperCase()],
                        ["Tamanho", tamanho(arquivo.size)],
                        ["Selecionado em", selecionadoEm?.toLocaleString("pt-BR")],
                      ] as const
                    ).map(([r, v]) => (
                      <div key={r} className="flex flex-wrap gap-x-1.5">
                        <dt className="text-ink-3">{r}:</dt>
                        <dd className="text-ink-2">{v}</dd>
                      </div>
                    ))}
                  </motion.dl>
                )}
              </AnimatePresence>
              {erroLeitura && (
                <p role="alert" className="campo-erro">
                  {erroLeitura}
                </p>
              )}
              <div className="assist__rodape justify-end">
                {arquivo && (
                  <Button variant="outline" onClick={reiniciar}>
                    Remover
                  </Button>
                )}
                <Button disabled={!arquivo || ocupado} onClick={analisar}>
                  {ocupado ? <>{giro} Lendo…</> : "Continuar"}
                </Button>
              </div>
            </div>
          )}

          {etapa === 2 && lido && (
            <div className="space-y-4">
              <p className="text-ink-3">
                {lido.formato === "xlsx"
                  ? `${lido.abas.length} aba(s) encontradas. Escolha quais processar, confira o tipo de dado e a associação das colunas.`
                  : "Arquivo sem abas: confira o tipo de dado e a associação das colunas."}
              </p>

              <div className="flex flex-wrap gap-3">
                {precisaMatricula && (
                  <label className="flex flex-col gap-1">
                    <span className={rotuloCampo}>Matrícula autorizada *</span>
                    <select
                      className={sel}
                      value={matricula}
                      onChange={(e) => setMatricula(e.target.value)}
                    >
                      <option value="">Selecione…</option>
                      {matriculas.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {precisaConta && (
                  <label className="flex flex-col gap-1">
                    <span className={rotuloCampo}>Conta bancária</span>
                    <select
                      className={sel}
                      value={conta}
                      onChange={(e) => setConta(e.target.value)}
                    >
                      <option value="">Sem conta</option>
                      {contas.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {precisaSafra && (
                  <label className="flex flex-col gap-1">
                    <span className={rotuloCampo}>Safra de destino *</span>
                    <select
                      className={sel}
                      value={safra}
                      onChange={(e) => setSafra(e.target.value)}
                    >
                      <option value="">Selecione…</option>
                      {safras.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.codigo}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {precisaAno && (
                  <label className="flex flex-col gap-1">
                    <span className={rotuloCampo}>Ano (quando a planilha não traz)</span>
                    <input
                      type="number"
                      className={`${sel} w-28 font-display tabular`}
                      value={ano}
                      onChange={(e) => setAno(Number(e.target.value))}
                    />
                  </label>
                )}
              </div>

              {lido.abas.map((a) => {
                const c = config[a.nome]!;
                const t = tipoPorId(c.tipo);
                const naoReconhecidas = a.cabecalhos.filter((h) => !c.mapa[h]);
                return (
                  <div key={a.nome} className={`${caixa} ${c.incluir ? "" : "opacity-75"}`}>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 font-semibold text-ink">
                        <input
                          type="checkbox"
                          className="size-4 cursor-pointer accent-[var(--accent)]"
                          checked={c.incluir}
                          disabled={!a.linhas.length}
                          onChange={(e) =>
                            setConfig({ ...config, [a.nome]: { ...c, incluir: e.target.checked } })
                          }
                        />
                        {a.nome}
                      </label>
                      <span className="text-xs text-ink-3">
                        {a.linhas.length
                          ? `${a.linhas.length} registro(s) · cabeçalho na linha ${a.linhaCabecalho}`
                          : "Aba vazia — será ignorada"}
                      </span>
                      <Selo tom={a.confianca === "alta" ? "ok" : "warn"}>
                        {a.confianca === "alta"
                          ? "Identificado"
                          : a.confianca === "baixa"
                            ? "Identificação incerta — confira"
                            : "Não identificado — classifique"}
                      </Selo>
                      <select
                        aria-label={`Tipo de dado de ${a.nome}`}
                        className={`${sel} ml-auto bg-surface`}
                        value={c.tipo}
                        onChange={(e) => {
                          const nt = tipoPorId(e.target.value);
                          setConfig({
                            ...config,
                            [a.nome]: {
                              ...c,
                              tipo: e.target.value,
                              mapa: nt ? mapearColunas(a.cabecalhos, nt) : {},
                            },
                          });
                        }}
                      >
                        <option value="">Tipo de dado…</option>
                        {tipos.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.rotulo}
                            {x.suportado ? "" : " (não suportado)"}
                          </option>
                        ))}
                      </select>
                    </div>
                    {t && !t.suportado && <p className="mt-2 text-error">{t.faltando}</p>}
                    {t && c.incluir && t.suportado && (
                      <>
                        <p className="mt-2 text-xs text-ink-3">
                          Destino: <b className="text-ink-2">{t.destino}</b>
                        </p>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {a.cabecalhos.map((h, i) => (
                            <label
                              key={h}
                              className="flex items-center gap-2 rounded-lg bg-surface px-2 py-1.5 ring-1 ring-[var(--sup-linha)]"
                            >
                              <span
                                className="w-1/2 truncate text-ink"
                                title={`${h} — ex.: ${a.linhas[0]?.valores[i] ?? ""}`}
                              >
                                {h}
                                <span className="block truncate text-xs text-ink-4">
                                  {String(a.linhas[0]?.valores[i] ?? "")}
                                </span>
                              </span>
                              <select
                                className={`${sel} w-1/2 ${c.mapa[h] ? "border-[rgba(61,122,79,.35)]" : ""}`}
                                value={c.mapa[h] ?? ""}
                                onChange={(e) =>
                                  setConfig({
                                    ...config,
                                    [a.nome]: { ...c, mapa: { ...c.mapa, [h]: e.target.value } },
                                  })
                                }
                              >
                                <option value="">— ignorar —</option>
                                {t.campos.map((f) => (
                                  <option key={f.chave} value={f.chave}>
                                    {f.rotulo}
                                    {f.obrigatorio ? " *" : ""}
                                  </option>
                                ))}
                              </select>
                            </label>
                          ))}
                        </div>
                        {naoReconhecidas.length > 0 && (
                          <p className="mt-2 text-xs text-ink-3">
                            Colunas não reconhecidas (não serão importadas):{" "}
                            {naoReconhecidas.join(", ")}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                );
              })}

              {pendenciasIdent.length > 0 && (
                <ul className="space-y-1 rounded-xl border border-[rgba(185,64,64,.3)] bg-error-soft px-4 py-3 text-error-strong">
                  {pendenciasIdent.map((p) => (
                    <li key={p} className="flex gap-2">
                      <CircleAlert size={15} className="mt-0.5 shrink-0" aria-hidden />
                      {p}
                    </li>
                  ))}
                </ul>
              )}
              <div className="assist__rodape">
                <Button variant="ghost" onClick={() => setEtapa(1)}>
                  Voltar
                </Button>
                <Button disabled={pendenciasIdent.length > 0 || ocupado} onClick={validarTudo}>
                  {ocupado ? <>{giro} Validando…</> : "Validar dados"}
                </Button>
              </div>
            </div>
          )}

          {etapa === 3 && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {abasIncluidas.map((a) => (
                  <Button
                    key={a.nome}
                    size="sm"
                    variant={abaVista === a.nome ? "default" : "outline"}
                    onClick={() => setAbaVista(a.nome)}
                  >
                    {a.nome}
                  </Button>
                ))}
              </div>
              {lido && lido.abas.filter((a) => !a.linhas.length).length > 0 && (
                <p className="text-xs text-ink-3">
                  Abas vazias:{" "}
                  {lido.abas
                    .filter((a) => !a.linhas.length)
                    .map((a) => a.nome)
                    .join(", ")}
                </p>
              )}
              {vista && "erro" in vista && <p className="campo-erro">{vista.erro}</p>}
              {vista && !("erro" in vista) && (
                <>
                  <div
                    className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
                    role="group"
                    aria-label="Filtrar linhas pela situação"
                  >
                    {(
                      [
                        ["Total", vista.resumo.total, "todos", "neutro"],
                        ["Novos", vista.resumo.novo, "novo", "ok"],
                        ["Importa, revisar", vista.resumo.revisao, "revisao", "warn"],
                        ["Já existentes", vista.resumo.existente, "existente", "neutro"],
                        ["Duplicados no arquivo", vista.resumo.duplicado, "duplicado", "neutro"],
                        ["Inválidos", vista.resumo.invalido, "invalido", "error"],
                      ] as const
                    ).map(([r, v, f, tom]) => (
                      <button
                        key={r}
                        type="button"
                        aria-pressed={filtro === f}
                        onClick={() => setFiltro(f)}
                        className={`rounded-xl border p-2.5 text-left transition ${
                          filtro === f
                            ? "border-accent bg-accent-soft shadow-[0_0_0_3px_var(--accent-soft)]"
                            : "border-border bg-surface hover:border-border-strong"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs text-ink-3">
                          <span aria-hidden className={`size-1.5 rounded-full ${COR_PONTO[tom]}`} />
                          {r}
                        </div>
                        <div
                          className={`font-display text-lg font-semibold tabular ${tom === "error" && v ? "text-error" : "text-ink"}`}
                        >
                          {v}
                        </div>
                      </button>
                    ))}
                  </div>
                  {vista.resumo.invalido > 0 && (
                    <div className="flex flex-wrap items-end gap-2 rounded-xl border border-[rgba(185,64,64,.35)] bg-error-soft p-3">
                      <p className="w-full text-error-strong">
                        Registros inválidos não podem ser gravados. Volte e corrija o mapeamento, ou
                        exclua-os da carga com uma justificativa.
                      </p>
                      <input
                        className={`${sel} min-w-64 flex-1 bg-surface`}
                        placeholder="Justificativa para excluir todos os inválidos"
                        value={justLote}
                        onChange={(e) => setJustLote(e.target.value)}
                      />
                      <Button
                        variant="outline"
                        disabled={!justLote.trim()}
                        onClick={() => {
                          const n = { ...excluidas };
                          for (const l of vista.linhas)
                            if (l.status === "invalido")
                              n[chaveLinha(l.aba, l.linha)] = justLote.trim();
                          setExcluidas(n);
                        }}
                      >
                        Excluir inválidos
                      </Button>
                    </div>
                  )}
                  <div className="max-h-[420px] overflow-auto rounded-xl border border-border bg-surface">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 z-[1] bg-surface-sunk shadow-[0_1px_0_var(--border)]">
                        <tr className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-3">
                          <th className="p-2 text-left">Linha</th>
                          <th className="p-2 text-left">Situação</th>
                          <th className="p-2 text-left">Dados de destino</th>
                          <th className="p-2 text-left">Motivos</th>
                          <th className="p-2 text-left">Excluir da carga</th>
                        </tr>
                      </thead>
                      <tbody>
                        {vista.linhas
                          .filter((l) => filtro === "todos" || l.status === filtro)
                          .slice(0, 300)
                          .map((l, i) => {
                            const k = chaveLinha(l.aba, l.linha);
                            const ex = k in excluidas;
                            return (
                              <tr
                                key={`${k}-${i}`}
                                className={`tab-linha border-t border-[var(--sup-linha)] align-top ${ex ? "opacity-50" : ""}`}
                              >
                                <td className="whitespace-nowrap p-2 font-display tabular">
                                  {l.linha}
                                  {l.rotulo ? ` · ${l.rotulo}` : ""}
                                </td>
                                <td className="p-2">
                                  <Selo tom={STATUS[l.status].tom}>{STATUS[l.status].rotulo}</Selo>
                                </td>
                                <td className="p-2 font-mono text-ink-2">
                                  {Object.entries(l.registro)
                                    .filter(
                                      ([kk, v]) =>
                                        v != null &&
                                        v !== "" &&
                                        !kk.endsWith("_id") &&
                                        kk !== "pesos_por_cultura",
                                    )
                                    .map(([kk, v]) => `${kk}: ${v}`)
                                    .join(" · ")}
                                </td>
                                <td className="p-2 text-ink-2">{l.motivos.join("; ")}</td>
                                <td className="p-2">
                                  <label className="flex items-center gap-1">
                                    <input
                                      type="checkbox"
                                      className="size-4 cursor-pointer accent-[var(--accent)]"
                                      aria-label={`Excluir a linha ${l.linha} da carga`}
                                      checked={ex}
                                      onChange={(e) => {
                                        const n = { ...excluidas };
                                        if (e.target.checked) n[k] = "";
                                        else delete n[k];
                                        setExcluidas(n);
                                      }}
                                    />
                                    {ex && (
                                      <input
                                        className={`h-7 w-40 rounded-md border bg-surface px-1.5 outline-none focus:border-accent ${excluidas[k]?.trim() ? "border-border" : "border-error"}`}
                                        placeholder="Justificativa *"
                                        value={excluidas[k]}
                                        onChange={(e) =>
                                          setExcluidas({ ...excluidas, [k]: e.target.value })
                                        }
                                      />
                                    )}
                                  </label>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-xs text-ink-3">Mostrando até 300 linhas do filtro atual.</p>
                </>
              )}
              {(invalidasPendentes > 0 || exclSemJust) && (
                <p role="alert" className="campo-erro">
                  {invalidasPendentes > 0
                    ? `${invalidasPendentes} registro(s) inválido(s) precisam ser corrigidos ou excluídos. `
                    : ""}
                  {exclSemJust ? "Toda linha excluída precisa de justificativa." : ""}
                </p>
              )}
              <div className="assist__rodape">
                <Button variant="ghost" onClick={() => setEtapa(2)}>
                  Voltar e corrigir
                </Button>
                <Button
                  disabled={!validasOk.length || invalidasPendentes > 0 || exclSemJust}
                  onClick={() => setEtapa(4)}
                >
                  Continuar
                </Button>
              </div>
            </div>
          )}

          {etapa === 4 && (
            <div className="space-y-4">
              <div className={`${caixa} grid gap-x-4 gap-y-2 sm:grid-cols-2`}>
                <div>
                  <span className="text-ink-3">Arquivo: </span>
                  <b className="break-all text-ink">{arquivo?.name}</b>
                </div>
                <div>
                  <span className="text-ink-3">Módulo: </span>
                  {modulo === "financeiro" ? "Financeiro" : "Produção"}
                </div>
                <div>
                  <span className="text-ink-3">Matrícula: </span>
                  {precisaMatricula ? matricula : "não se aplica"}
                </div>
                <div>
                  <span className="text-ink-3">Tipo / destino: </span>
                  {validasOk
                    .map(([n, v]) => `${n}: ${tipoPorId(config[n]!.tipo)?.rotulo} → ${v.destino}`)
                    .join(" | ")}
                </div>
              </div>
              <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(
                  [
                    [
                      "Serão importados",
                      totais.importar,
                      "ok",
                      totais.revisao ? `${totais.revisao} pendentes de revisão` : null,
                    ],
                    ["Duplicados ignorados", totais.ignorar, "neutro", null],
                    [
                      "Rejeitados / excluídos",
                      totais.rejeitar + totais.excluidos,
                      totais.rejeitar + totais.excluidos ? "error" : "neutro",
                      null,
                    ],
                  ] as const
                ).map(([r, v, tom, apoio]) => (
                  <div key={r} className="rounded-xl border border-border bg-surface p-3">
                    <dt className="flex items-center gap-1.5 text-xs text-ink-3">
                      <span aria-hidden className={`size-1.5 rounded-full ${COR_PONTO[tom]}`} />
                      {r}
                    </dt>
                    <dd className="font-display text-2xl font-semibold tabular text-ink">{v}</dd>
                    {apoio ? <dd className="text-xs text-warn">{apoio}</dd> : null}
                  </div>
                ))}
              </dl>
              {Object.entries(validacoes)
                .filter(([, v]) => "erro" in v)
                .map(([n, v]) => (
                  <p key={n} className="campo-erro">
                    Aviso: "{n}" não será importada — {(v as { erro: string }).erro}
                  </p>
                ))}
              {totais.importar === 0 && (
                <p className="text-ink-3">
                  Nenhum registro novo para gravar — tudo já existe ou foi excluído.
                </p>
              )}
              <div className="assist__rodape flex-wrap">
                <Button variant="ghost" disabled={ocupado} onClick={() => setEtapa(3)}>
                  Voltar e corrigir
                </Button>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    disabled={ocupado}
                    onClick={() => {
                      reiniciar();
                      toast.info("Importação cancelada — nada foi gravado");
                    }}
                  >
                    Cancelar importação
                  </Button>
                  <Button disabled={ocupado} onClick={confirmarImportacao}>
                    {ocupado ? <>{giro} Gravando…</> : "Confirmar e importar"}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {etapa === 5 && (
            <div className="space-y-4">
              {Object.entries(resultados).map(([n, r]) =>
                "importacao_id" in r ? (
                  <div
                    key={n}
                    className={`rounded-xl border p-4 ${r.status === "falhou" ? "border-error bg-error-soft/50" : "border-border bg-surface"}`}
                  >
                    <div className="mb-3 flex flex-wrap items-center gap-2 font-semibold text-ink">
                      <span>
                        {n} → {r.destino}
                      </span>
                      {r.status === "falhou" ? (
                        <Selo tom="error">Falhou</Selo>
                      ) : (
                        <Selo tom="ok">Concluída</Selo>
                      )}
                    </div>
                    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {(
                        [
                          ["Importados", r.importados],
                          ["Ignorados (duplicidade)", r.duplicados],
                          ["Rejeitados", r.rejeitados],
                          ["Pendentes de revisão", r.revisao],
                          ["Excluídos pelo usuário", r.excluidos],
                        ] as const
                      ).map(([rot, v]) => (
                        <div key={rot}>
                          <dt className="text-xs text-ink-3">{rot}</dt>
                          <dd className="font-display text-lg font-semibold tabular text-ink">
                            {v}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    {r.erro && (
                      <p className="campo-erro mt-2">
                        Erro: {r.erro}. Os {r.importados} registro(s) já gravados não serão
                        duplicados ao reprocessar.
                      </p>
                    )}
                    {r.rejeitadas.length > 0 && (
                      <>
                        <ul className="mt-2 max-h-40 list-disc overflow-auto pl-5 text-xs text-ink-2">
                          {r.rejeitadas.slice(0, 50).map((x, i) => (
                            <li key={i}>
                              Linha {x.linha}: {x.motivos.join("; ")}
                            </li>
                          ))}
                        </ul>
                        <Button
                          size="sm"
                          variant="outline"
                          className="mt-2"
                          onClick={() =>
                            baixarCsv(`rejeitados_${arquivo?.name ?? "importacao"}.csv`, [
                              ["aba", "linha", "motivos", "dados"],
                              ...r.rejeitadas.map((x) => [
                                x.aba ?? "",
                                String(x.linha),
                                x.motivos.join(" | "),
                                JSON.stringify(x.dados ?? {}),
                              ]),
                            ])
                          }
                        >
                          Baixar relatório de rejeitados (CSV)
                        </Button>
                      </>
                    )}
                  </div>
                ) : (
                  <div
                    key={n}
                    role="alert"
                    className="rounded-xl border border-error bg-error-soft p-4 text-error-strong"
                  >
                    {n}: a importação não foi gravada — {r.erro}
                  </div>
                ),
              )}
              <div className="assist__rodape justify-end">
                {houveFalha && (
                  <Button variant="outline" disabled={ocupado} onClick={confirmarImportacao}>
                    {ocupado ? <>{giro} Reprocessando…</> : "Reprocessar"}
                  </Button>
                )}
                <Button onClick={reiniciar}>Nova importação</Button>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
