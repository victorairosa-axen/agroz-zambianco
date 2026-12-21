import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { Info, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useIsMobile } from "@/hooks/use-mobile";
import { BotaoSalvar } from "@/visual";
import {
  DATA_INCOMPLETA,
  alternar,
  alternarTodas,
  aplicacoesDaGleba,
  glebasDeOrigem,
  linhasDaPrevia,
  linhasParaCopiar,
  rotuloCopiar,
  somaNoDestino,
  totalNoDestino,
  type EscolhaDaLinha,
  type LinhaDaCopia,
} from "@/lib/producao/copiarAplicacoes";
import {
  dataUtil,
  normalizar,
  origemDoUso,
  type PrecoUsado,
  type Referencias,
} from "@/lib/producao/sugestoes";
import { avisoVencimento, type UltimosVencimentos } from "@/lib/producao/vencimentos";
import { hojeISO } from "@/lib/utils";
import { C, NotaSugestao, mono } from "./grade";
import {
  DadosProducao,
  Gleba,
  SELO_PADRAO,
  STATUS_SELO,
  SafraResumo,
  fmt,
  inputStyle,
  rotuloCampo,
  th,
} from "./comum";

/** Tempo para o "Salvo" aparecer no botão antes de o diálogo fechar. */
const MS_FECHAR = 650;

/** Rótulo do diálogo: um pouco maior no celular. */
const rotulo = `${rotuloCampo} max-sm:texto-mini`;

/** Copiar aplicações de outra gleba para a gleba aberta.
 *
 *  Escolhe a safra e a gleba de origem, mostra a prévia com caixas para marcar
 *  e grava pela rota de lote que já existe: as linhas entram no fim da gleba de
 *  destino, com preço/ha e totais recalculados pela área dela. A data da
 *  aplicação fica em branco. O preço é o da gleba de origem; quando o último preço
 *  do produto é outro, a pessoa escolhe por linha qual vai. O vencimento vem do
 *  último lançamento do mesmo produto e fornecedor na safra de destino, como
 *  sugestão que dá para alterar ou limpar aqui mesmo. Nada é apagado. */
export function CopiarAplicacoesDialog({
  aberto,
  aoFechar,
  destino,
  safras,
  safraAtualId,
  aoCopiar,
  vencimentos,
  erroVencimentos,
  referencias,
}: {
  aberto: boolean;
  aoFechar: () => void;
  destino: Gleba;
  safras: SafraResumo[];
  safraAtualId: string;
  /** grava as linhas (POST no lote) e recarrega; lança erro se falhar */
  aoCopiar: (linhas: Record<string, unknown>[]) => Promise<void>;
  /** últimos vencimentos da safra aberta; vazio enquanto carrega */
  vencimentos: UltimosVencimentos | undefined;
  erroVencimentos?: Error | undefined;
  referencias: Referencias | undefined;
}) {
  const [safraOrigem, setSafraOrigem] = useState(safraAtualId);
  const [glebaOrigem, setGlebaOrigem] = useState("");
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [escolhas, setEscolhas] = useState<Record<string, EscolhaDaLinha>>({});
  const celular = useIsMobile();
  const [erro, setErro] = useState<string | null>(null);
  const [concluido, setConcluido] = useState(false);
  // um envio por vez: clique duplo não pode copiar duas vezes
  const enviando = useRef(false);
  const fechar = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ao abrir, começa da safra aberta e sem gleba escolhida
  useEffect(() => {
    if (!aberto) return;
    setSafraOrigem(safraAtualId);
    setGlebaOrigem("");
    setMarcadas(new Set());
    setEscolhas({});
    setErro(null);
    setConcluido(false);
  }, [aberto, safraAtualId, destino.id]);
  useEffect(
    () => () => {
      if (fechar.current) clearTimeout(fechar.current);
    },
    [],
  );

  // a safra inteira, sem recorte de produtor (a da tela já vem do cache)
  const { data: dados, error: erroDados } = useSWR<DadosProducao>(
    aberto && safraOrigem ? `/producao/safras/${safraOrigem}/dados` : null,
    apiFetch,
  );
  const carregando = aberto && !!safraOrigem && !dados && !erroDados;
  const glebas = useMemo(
    () => glebasDeOrigem(dados?.glebas ?? [], destino.id),
    [dados, destino.id],
  );
  const glebaEscolhida = glebas.find((g) => g.id === glebaOrigem);
  const aplicacoes = useMemo(
    () => (glebaEscolhida ? aplicacoesDaGleba(dados?.aplicacoes ?? [], glebaEscolhida.id) : []),
    [dados, glebaEscolhida],
  );
  const linhas = linhasDaPrevia(aplicacoes, escolhas, {
    ultimos: vencimentos,
    mesmaSafra: safraOrigem === safraAtualId,
    referencias,
  });
  const todasMarcadas = aplicacoes.length > 0 && aplicacoes.every((a) => marcadas.has(a.id));
  const algumaMarcada = aplicacoes.some((a) => marcadas.has(a.id));
  const qtd = aplicacoes.filter((a) => marcadas.has(a.id)).length;
  const hoje = hojeISO();
  const soma = somaNoDestino(linhas, marcadas, destino.area_ha);
  const escolher = (id: string, escolha: EscolhaDaLinha) => {
    setErro(null);
    setEscolhas((e) => ({ ...e, [id]: { ...e[id], ...escolha } }));
  };

  function escolherGleba(id: string) {
    setGlebaOrigem(id);
    setEscolhas({});
    setErro(null);
    // começa com tudo marcado; a pessoa desmarca o que não quer
    setMarcadas(new Set(aplicacoesDaGleba(dados?.aplicacoes ?? [], id).map((a) => a.id)));
  }

  async function copiar() {
    if (enviando.current || concluido || qtd === 0 || !vencimentos) return;
    enviando.current = true;
    setErro(null);
    try {
      await aoCopiar(linhasParaCopiar(linhas, marcadas, destino.id));
      setConcluido(true);
      fechar.current = setTimeout(aoFechar, MS_FECHAR);
    } catch (e) {
      setErro((e as Error).message);
      throw e;
    } finally {
      enviando.current = false;
    }
  }

  const celula: React.CSSProperties = {
    padding: "9px 10px",
    whiteSpace: "nowrap",
    verticalAlign: "top",
  };
  const numero: React.CSSProperties = { ...celula, textAlign: "right", fontFamily: mono };

  const marcarTodas = (
    <Checkbox
      checked={todasMarcadas ? true : algumaMarcada ? "indeterminate" : false}
      onCheckedChange={() => setMarcadas(alternarTodas(aplicacoes, marcadas))}
      aria-label="Marcar todas"
    />
  );
  const marcarLinha = (a: LinhaDaCopia) => (
    <Checkbox
      checked={marcadas.has(a.id)}
      onCheckedChange={() => setMarcadas(alternar(marcadas, a.id))}
      aria-label={`Copiar ${a.nome_comercial ?? "aplicação"}`}
    />
  );
  const precoDe = (a: LinhaDaCopia) => (
    <PrecoDaCopia
      linha={a}
      origem={glebaEscolhida?.codigo ?? ""}
      desligado={!marcadas.has(a.id)}
      aoEscolher={(ultimoPreco) => escolher(a.id, { ultimoPreco })}
    />
  );
  const vencimentoDe = (a: LinhaDaCopia) =>
    vencimentos ? (
      <VencimentoDaCopia
        linha={a}
        hoje={hoje}
        desligado={!marcadas.has(a.id)}
        aoMudar={(vencimento) => escolher(a.id, { vencimento })}
      />
    ) : (
      "…"
    );

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-20px)] overflow-y-auto p-5 sm:max-w-[980px] sm:p-6">
        <DialogHeader>
          <DialogTitle>Copiar aplicações para a gleba {destino.codigo}</DialogTitle>
          <DialogDescription>
            Escolha a gleba de origem e marque o que copiar. Os valores por gleba são recalculados
            pela área de {destino.codigo} ({fmt(destino.area_ha)} ha).
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-3">
          <label className="flex min-w-[200px] flex-1 flex-col gap-1.5">
            <span className={rotulo}>Safra de origem</span>
            <select
              value={safraOrigem}
              onChange={(e) => {
                setSafraOrigem(e.target.value);
                setGlebaOrigem("");
                setMarcadas(new Set());
                setEscolhas({});
              }}
              style={{ ...inputStyle, cursor: "pointer" }}
            >
              {safras.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.codigo} — {(STATUS_SELO[s.status] ?? SELO_PADRAO).label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-[200px] flex-1 flex-col gap-1.5">
            <span className={rotulo}>Gleba de origem</span>
            <select
              value={glebaOrigem}
              onChange={(e) => escolherGleba(e.target.value)}
              disabled={carregando || glebas.length === 0}
              style={{ ...inputStyle, cursor: "pointer" }}
            >
              <option value="">
                {carregando
                  ? "Carregando glebas…"
                  : glebas.length
                    ? "Escolha a gleba"
                    : "Nenhuma outra gleba com aplicações"}
              </option>
              {glebas.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.codigo} — {g.talhao ?? g.imovel} · {fmt(g.area_ha, 1)} ha · {g.qtd_aplicacoes}{" "}
                  itens
                </option>
              ))}
            </select>
          </label>
        </div>

        {erroDados && (
          <p role="alert" className="campo-erro">
            Não foi possível carregar a safra: {(erroDados as Error).message}
          </p>
        )}

        {erroVencimentos && !vencimentos && (
          <p role="alert" className="campo-erro">
            Não foi possível carregar os vencimentos da safra: {erroVencimentos.message}
          </p>
        )}

        {glebaEscolhida && celular && (
          <div className="flex flex-col gap-2.5">
            <label className="flex min-h-11 items-center gap-3 texto-pequeno font-semibold text-ink">
              {marcarTodas}
              Marcar todas
            </label>
            {linhas.map((a) => (
              <div
                key={a.id}
                className="rounded-xl border border-[var(--sup-linha)] p-3 texto-pequeno"
                style={{ opacity: marcadas.has(a.id) ? 1 : 0.55 }}
              >
                <label className="flex min-h-9 items-start gap-3">
                  <span className="pt-0.5">{marcarLinha(a)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink">{a.nome_comercial ?? "—"}</span>
                    <span className="block texto-mini text-ink-3">
                      {[
                        a.aplicacao ? `${a.aplicacao}ª aplicação` : null,
                        a.ingrediente_ativo,
                        `${fmt(a.dose_ha, 3)} ${a.unidade_medida ?? ""}/ha`,
                        a.empresa,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </label>
                <div className="mt-2 border-t border-[var(--sup-linha)] pt-2">
                  <span className={rotulo}>Preço</span>
                  {precoDe(a)}
                </div>
                <div className="mt-2">
                  <span className={rotulo}>Vencimento</span>
                  {vencimentoDe(a)}
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-[var(--sup-linha)] pt-2">
                  <span className={rotulo}>Total em {destino.codigo}</span>
                  <span className="font-semibold" style={{ fontFamily: mono }}>
                    R$ {fmt(totalNoDestino(a, destino.area_ha))}
                  </span>
                </div>
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-3 rounded-xl bg-[var(--surface-sunk)] p-3 texto-pequeno font-semibold">
              <span>
                {qtd} de {linhas.length} marcadas
              </span>
              <span style={{ fontFamily: mono }}>R$ {fmt(soma)}</span>
            </div>
          </div>
        )}

        {glebaEscolhida && !celular && (
          <div className="rolagem-x rounded-xl border border-[var(--sup-linha)]">
            <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "var(--surface-sunk)" }}>
                  <th style={{ ...th, width: 36 }}>{marcarTodas}</th>
                  <th style={{ ...th, textAlign: "right" }}>Apl.</th>
                  <th style={th}>Produto</th>
                  <th style={{ ...th, textAlign: "right" }}>Dose/ha</th>
                  <th style={th}>Preço</th>
                  <th style={th}>Un.</th>
                  <th style={th}>Fornecedor</th>
                  <th style={th}>Vencimento</th>
                  <th style={{ ...th, textAlign: "right" }}>Total em {destino.codigo}</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((a) => (
                  <tr
                    key={a.id}
                    onClick={() => setMarcadas(alternar(marcadas, a.id))}
                    style={{
                      borderTop: "1px solid var(--sup-linha)",
                      cursor: "pointer",
                      opacity: marcadas.has(a.id) ? 1 : 0.5,
                    }}
                  >
                    <td style={celula} onClick={(e) => e.stopPropagation()}>
                      {marcarLinha(a)}
                    </td>
                    <td style={numero}>{a.aplicacao ?? "—"}</td>
                    <td style={{ ...celula, whiteSpace: "normal" }}>
                      <span className="block font-semibold">{a.nome_comercial ?? "—"}</span>
                      <span className="block texto-micro text-ink-3">{a.ingrediente_ativo}</span>
                    </td>
                    <td style={numero}>{fmt(a.dose_ha, 3)}</td>
                    <td
                      style={{ ...celula, cursor: "default" }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {precoDe(a)}
                    </td>
                    <td style={celula}>{a.unidade_medida ?? "—"}</td>
                    <td style={{ ...celula, whiteSpace: "normal" }}>{a.empresa ?? "—"}</td>
                    <td
                      style={{ ...celula, cursor: "default" }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {vencimentoDe(a)}
                    </td>
                    <td style={numero}>{fmt(totalNoDestino(a, destino.area_ha))}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr
                  style={{
                    borderTop: "1px solid var(--sup-linha)",
                    background: "var(--surface-sunk)",
                  }}
                >
                  <td colSpan={8} style={{ ...celula, fontWeight: 600 }}>
                    {qtd} de {linhas.length} marcadas
                  </td>
                  <td style={{ ...numero, fontWeight: 700 }}>R$ {fmt(soma)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        <div className="flex items-start gap-2 rounded-lg bg-[var(--surface-sunk)] p-3 texto-pequeno text-ink-2">
          <Info className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
          <p className="m-0">
            As aplicações entram no fim da gleba {destino.codigo}
            {destino.qtd_aplicacoes === 1
              ? ", depois do lançamento que ela já tem (ele fica como está)"
              : destino.qtd_aplicacoes > 1
                ? `, depois dos ${destino.qtd_aplicacoes} lançamentos que ela já tem (eles ficam como estão)`
                : ""}
            . Preço e vencimento você escolhe acima. A data da aplicação fica em branco. Nada é
            apagado.
          </p>
        </div>

        {erro && (
          <p role="alert" className="campo-erro">
            Não foi possível copiar: {erro}
          </p>
        )}

        <DialogFooter className="gap-2 border-t border-[var(--sup-linha)] pt-4">
          <Button variant="outline" type="button" onClick={aoFechar}>
            Cancelar
          </Button>
          <BotaoSalvar
            aoSalvar={copiar}
            disabled={concluido || qtd === 0 || !vencimentos}
            className="h-10 px-4"
          >
            {rotuloCopiar(qtd)}
          </BotaoSalvar>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Preço que vai na cópia: o da gleba de origem e, quando é outro, o último preço
 *  do produto como segunda opção. */
function PrecoDaCopia({
  linha,
  origem,
  desligado,
  aoEscolher,
}: {
  linha: LinhaDaCopia;
  /** código da gleba de origem */
  origem: string;
  desligado: boolean;
  aoEscolher: (ultimo: PrecoUsado | undefined) => void;
}) {
  const { ultimoPreco } = linha;
  if (!ultimoPreco)
    return (
      <span className="block py-0.5">
        <span className="block font-semibold" style={{ fontFamily: mono }}>
          {fmt(linha.precoOrigem)}
        </span>
        <span className="block texto-micro text-ink-3 max-sm:texto-mini">da gleba {origem}</span>
      </span>
    );
  const opcoes = [
    {
      ultimo: false,
      preco: linha.precoOrigem,
      titulo: `da gleba ${origem}`,
      detalhe: origemDoUso({
        empresa: linha.empresa ?? null,
        data: dataUtil(linha.data_aplicacao),
      }),
    },
    {
      ultimo: true,
      preco: ultimoPreco.preco,
      titulo: "último preço",
      detalhe: origemDoUso(ultimoPreco),
    },
  ];
  const outroFornecedor =
    linha.usaUltimoPreco && normalizar(ultimoPreco.empresa) !== normalizar(linha.empresa);
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0" disabled={desligado}>
      <legend className="sr-only">Preço de {linha.nome_comercial}</legend>
      {opcoes.map((o) => {
        const ativa = o.ultimo === linha.usaUltimoPreco;
        return (
          <label
            key={o.titulo}
            className={`mt-1 flex items-start gap-2 rounded-lg border px-2 py-1.5 first-of-type:mt-0 max-sm:min-h-11 ${
              ativa ? "border-accent bg-accent-soft" : "border-[var(--sup-linha)]"
            } ${desligado ? "" : "cursor-pointer"}`}
          >
            <input
              type="radio"
              name={`preco-${linha.id}`}
              checked={ativa}
              onChange={() => aoEscolher(o.ultimo ? ultimoPreco : undefined)}
              className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]"
            />
            <span className="min-w-0">
              <span className="block">
                <span className="font-semibold" style={{ fontFamily: mono }}>
                  {fmt(o.preco)}
                </span>{" "}
                <span className="texto-micro text-ink-2 max-sm:texto-mini">{o.titulo}</span>
              </span>
              <span className="block whitespace-normal texto-micro text-ink-3 max-sm:texto-mini">
                {o.detalhe}
              </span>
            </span>
          </label>
        );
      })}
      {outroFornecedor && linha.empresa && (
        <span className="mt-1 block whitespace-normal texto-micro text-ink-3 max-sm:texto-mini">
          Muda só o preço. O fornecedor continua {linha.empresa}.
        </span>
      )}
    </fieldset>
  );
}

/** Vencimento que vai na cópia: sugerido, alterável e com botão de limpar. */
function VencimentoDaCopia({
  linha,
  hoje,
  desligado,
  aoMudar,
}: {
  linha: LinhaDaCopia;
  hoje: string;
  desligado: boolean;
  aoMudar: (vencimento: string) => void;
}) {
  const campo = useRef<HTMLInputElement>(null);
  const { vencimentoSugerido: sugerido, vencimentoInvalido: invalido } = linha;
  const nome = linha.nome_comercial ?? "aplicação";
  // o campo guarda o que está sendo digitado; só uma sugestão nova escreve nele
  useEffect(() => {
    if (sugerido && campo.current) campo.current.value = sugerido.vencimento;
  }, [sugerido?.vencimento]); // eslint-disable-line react-hooks/exhaustive-deps
  const ler = (c: HTMLInputElement) => (c.validity.badInput ? DATA_INCOMPLETA : c.value);
  return (
    <span className="block sm:w-[158px]">
      <span className="flex items-center gap-1">
        <input
          ref={campo}
          type="date"
          max="2100-12-31"
          defaultValue={linha.vencimento ?? ""}
          disabled={desligado}
          aria-label={`Vencimento de ${nome}`}
          aria-invalid={invalido}
          onChange={(e) => aoMudar(ler(e.currentTarget))}
          onBlur={(e) => {
            // data pela metade num campo que já estava vazio não avisa ao digitar
            const lido = ler(e.currentTarget);
            if ((lido === DATA_INCOMPLETA) !== invalido) aoMudar(lido);
          }}
          className="min-w-0 flex-1 rounded-lg px-2 py-1.5 outline-offset-0 focus-visible:ring-2 focus-visible:ring-ring max-sm:h-11 max-sm:text-[16px]"
          style={{
            fontFamily: mono,
            background: "#fff",
            border: `1px ${sugerido ? "dashed" : "solid"} ${
              invalido ? "var(--error)" : sugerido ? C.azul : "var(--border-strong)"
            }`,
            color: sugerido ? C.azul : C.tinta,
          }}
        />
        {(linha.vencimento || invalido) && (
          <button
            type="button"
            disabled={desligado}
            onClick={() => {
              if (campo.current) campo.current.value = "";
              aoMudar("");
            }}
            title="Limpar vencimento"
            aria-label={`Limpar vencimento de ${nome}`}
            className="inline-grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-ink-3 hover:bg-error-soft hover:text-error max-sm:size-11"
          >
            <X size={15} strokeWidth={2.2} aria-hidden />
          </button>
        )}
      </span>
      <NotaSugestao
        detalhe={sugerido ? origemDoUso(sugerido) : undefined}
        aviso={
          invalido ? "Data incompleta: complete ou limpe" : avisoVencimento(linha.vencimento, hoje)
        }
      />
    </span>
  );
}
