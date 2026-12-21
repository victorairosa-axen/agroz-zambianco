import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { Info } from "lucide-react";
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
import { BotaoSalvar } from "@/visual";
import {
  alternar,
  alternarTodas,
  aplicacoesDaGleba,
  glebasDeOrigem,
  linhasParaCopiar,
  rotuloCopiar,
  somaNoDestino,
  totalNoDestino,
} from "@/lib/producao/copiarAplicacoes";
import { ultimoPrecoDiferente, type Referencias } from "@/lib/producao/sugestoes";
import { vencimentoParaCopiar, type UltimosVencimentos } from "@/lib/producao/vencimentos";
import { hojeISO } from "@/lib/utils";
import { C, mono } from "./grade";
import {
  DadosProducao,
  Gleba,
  SELO_PADRAO,
  STATUS_SELO,
  SafraResumo,
  dataBr,
  fmt,
  inputStyle,
  rotuloCampo,
  th,
} from "./comum";

/** Tempo para o "Salvo" aparecer no botão antes de o diálogo fechar. */
const MS_FECHAR = 650;

/** Copiar aplicações de outra gleba para a gleba aberta.
 *
 *  Escolhe a safra e a gleba de origem, mostra a prévia com caixas para marcar
 *  e grava pela rota de lote que já existe: as linhas entram no fim da gleba de
 *  destino, com preço/ha e totais recalculados pela área dela. A data da
 *  aplicação fica em branco; o vencimento vem do último lançamento do mesmo
 *  produto e fornecedor na safra de destino e aparece na prévia. O preço é o da
 *  origem, com aviso quando o último preço é outro. Nada é apagado. */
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
  const todasMarcadas = aplicacoes.length > 0 && aplicacoes.every((a) => marcadas.has(a.id));
  const algumaMarcada = aplicacoes.some((a) => marcadas.has(a.id));
  const qtd = aplicacoes.filter((a) => marcadas.has(a.id)).length;
  const soma = somaNoDestino(aplicacoes, marcadas, destino.area_ha);
  const mesmaSafra = safraOrigem === safraAtualId;
  const hoje = hojeISO();

  function escolherGleba(id: string) {
    setGlebaOrigem(id);
    setErro(null);
    // começa com tudo marcado; a pessoa desmarca o que não quer
    setMarcadas(new Set(aplicacoesDaGleba(dados?.aplicacoes ?? [], id).map((a) => a.id)));
  }

  async function copiar() {
    if (enviando.current || concluido || qtd === 0 || !vencimentos) return;
    enviando.current = true;
    setErro(null);
    try {
      await aoCopiar(
        linhasParaCopiar(aplicacoes, marcadas, destino.id, {
          ultimos: vencimentos,
          mesmaSafra,
        }),
      );
      setConcluido(true);
      fechar.current = setTimeout(aoFechar, MS_FECHAR);
    } catch (e) {
      setErro((e as Error).message);
      throw e;
    } finally {
      enviando.current = false;
    }
  }

  const celula: React.CSSProperties = { padding: "9px 10px", whiteSpace: "nowrap" };
  const numero: React.CSSProperties = { ...celula, textAlign: "right", fontFamily: mono };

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
            <span className={rotuloCampo}>Safra de origem</span>
            <select
              value={safraOrigem}
              onChange={(e) => {
                setSafraOrigem(e.target.value);
                setGlebaOrigem("");
                setMarcadas(new Set());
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
            <span className={rotuloCampo}>Gleba de origem</span>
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

        {glebaEscolhida && (
          <div className="rolagem-x rounded-xl border border-[var(--sup-linha)]">
            <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "var(--surface-sunk)" }}>
                  <th style={{ ...th, width: 36 }}>
                    <Checkbox
                      checked={todasMarcadas ? true : algumaMarcada ? "indeterminate" : false}
                      onCheckedChange={() => setMarcadas(alternarTodas(aplicacoes, marcadas))}
                      aria-label="Marcar todas"
                    />
                  </th>
                  <th style={{ ...th, textAlign: "right" }}>Apl.</th>
                  <th style={th}>Produto</th>
                  <th style={th}>Ingrediente</th>
                  <th style={{ ...th, textAlign: "right" }}>Dose/ha</th>
                  <th style={{ ...th, textAlign: "right" }}>Preço</th>
                  <th style={th}>Un.</th>
                  <th style={th}>Fornecedor</th>
                  <th style={th}>Vencimento</th>
                  <th style={{ ...th, textAlign: "right" }}>Total em {destino.codigo}</th>
                </tr>
              </thead>
              <tbody>
                {aplicacoes.map((a) => {
                  const marcada = marcadas.has(a.id);
                  const vencimento = vencimentoParaCopiar(a, vencimentos, mesmaSafra);
                  const vencido = !!vencimento && vencimento < hoje;
                  const ultimo = ultimoPrecoDiferente(a, referencias);
                  return (
                    <tr
                      key={a.id}
                      onClick={() => setMarcadas(alternar(marcadas, a.id))}
                      style={{
                        borderTop: "1px solid var(--sup-linha)",
                        cursor: "pointer",
                        opacity: marcada ? 1 : 0.5,
                      }}
                    >
                      <td style={celula} onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={marcada}
                          onCheckedChange={() => setMarcadas(alternar(marcadas, a.id))}
                          aria-label={`Copiar ${a.nome_comercial ?? "aplicação"}`}
                        />
                      </td>
                      <td style={numero}>{a.aplicacao ?? "—"}</td>
                      <td style={{ ...celula, fontWeight: 600 }}>{a.nome_comercial ?? "—"}</td>
                      <td style={{ ...celula, whiteSpace: "normal", minWidth: 150 }}>
                        {a.ingrediente_ativo ?? "—"}
                      </td>
                      <td style={numero}>{fmt(a.dose_ha, 3)}</td>
                      <td style={numero}>
                        {fmt(a.preco)}
                        {ultimo && (
                          <span
                            className="block texto-micro"
                            style={{ color: C.ambar }}
                            title="A cópia leva o preço da gleba de origem. Para usar o último, altere na grade."
                          >
                            último: {fmt(ultimo.preco)}
                            {ultimo.data ? ` em ${dataBr(ultimo.data).slice(0, 5)}` : ""}
                          </span>
                        )}
                      </td>
                      <td style={celula}>{a.unidade_medida ?? "—"}</td>
                      <td style={celula}>{a.empresa ?? "—"}</td>
                      <td style={{ ...celula, fontFamily: mono }}>
                        {vencimentos ? dataBr(vencimento) : "…"}
                        {vencido && (
                          <span className="block texto-micro" style={{ color: C.ambar }}>
                            já passou
                          </span>
                        )}
                      </td>
                      <td style={numero}>{fmt(totalNoDestino(a, destino.area_ha))}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr
                  style={{
                    borderTop: "1px solid var(--sup-linha)",
                    background: "var(--surface-sunk)",
                  }}
                >
                  <td colSpan={9} style={{ ...celula, fontWeight: 600 }}>
                    {qtd} de {aplicacoes.length} marcadas
                    {/* no celular o total fica fora da tela: repete aqui */}
                    <span className="sm:hidden"> · R$ {fmt(soma)}</span>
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
            . O vencimento é o último lançado nesta safra para o mesmo produto e fornecedor; confira
            e altere na grade se precisar. A data da aplicação fica em branco. Nada é apagado.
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
