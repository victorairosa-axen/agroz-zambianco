import { useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { LayoutGroup, motion } from "motion/react";
import { Copy, FlaskConical, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AjudaGrade, Coluna, Grade, mono } from "@/components/producao/grade";
import { apiFetch } from "@/lib/api";
import {
  normalizar,
  opcoesDePreco,
  origemDoUso,
  propostaDoProduto,
  sugestoesPara,
  type Referencias,
} from "@/lib/producao/sugestoes";
import { ultimosVencimentos, vencimentoNaGrade } from "@/lib/producao/vencimentos";
import { hojeISO } from "@/lib/utils";
import { BarraProgresso, MOLA, NumerosDetalhe, Superficie } from "@/visual";
import { Aplicacao, DadosProducao, compact, fmt, linhaStyle, num, th } from "./comum";
import { CopiarAplicacoesDialog } from "./CopiarAplicacoesDialog";
import type { Producao } from "./useProducao";

const REFERENCIAS = "/producao/aplicacoes/referencias";
/** Espera depois da última gravação para reler as sugestões, em ms. */
const ESPERA_SUGESTOES = 1500;

export function AbaOrcamentoPreparo({ fin }: { fin: Producao }) {
  // referência do autocompletar: lida ao abrir a aba (todas as safras) e depois de
  // gravar, para o preço recém-lançado já valer como o último; o filtro de cada
  // tecla roda no navegador. Se falhar, a grade segue sem lista.
  const { data: referencias, mutate: recarregarReferencias } = useSWR<Referencias>(
    REFERENCIAS,
    apiFetch,
    { revalidateOnFocus: false, revalidateOnReconnect: false, revalidateIfStale: false },
  );
  const {
    D,
    aplicacoesGleba,
    colAplicacoes,
    colarBloco,
    criarLinha,
    custoTotal,
    excluirLinha,
    filtrandoProdutor,
    glebaAtual,
    glebasFiltradas,
    gravarCelula,
    recarregar,
    safraId,
    safras,
    setGlebaSel,
  } = fin;
  const [copiando, setCopiando] = useState(false);

  // vencimentos: valem os da safra inteira. Com o filtro de produtor a tela só tem
  // as glebas dele, então a safra completa é lida à parte.
  const {
    data: safraInteira,
    error: erroSafraInteira,
    mutate: recarregarSafraInteira,
  } = useSWR<DadosProducao>(
    filtrandoProdutor && safraId ? `/producao/safras/${safraId}/dados` : null,
    apiFetch,
  );
  const aplicacoesSafra = filtrandoProdutor ? safraInteira?.aplicacoes : D.aplicacoes;
  const vencimentos = useMemo(
    () => (aplicacoesSafra ? ultimosVencimentos(aplicacoesSafra) : undefined),
    [aplicacoesSafra],
  );

  /** Depois de gravar: atualiza preço e vencimento sugeridos, sem segurar a tela.
   *  Aceitar um produto grava várias células em seguida: relê uma vez só, no fim. */
  const releitura = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function atualizarSugestoes() {
    clearTimeout(releitura.current);
    releitura.current = setTimeout(() => {
      // com o valor na mão, vale mesmo se a aba já foi fechada; se falhar, fica a lista anterior
      recarregarReferencias(apiFetch<Referencias>(REFERENCIAS), { revalidate: false }).catch(
        () => undefined,
      );
      if (filtrandoProdutor) void recarregarSafraInteira();
    }, ESPERA_SUGESTOES);
  }

  /** Copiar de outra gleba: grava pela rota de lote que já existe (só acrescenta). */
  async function copiarAplicacoes(linhas: Record<string, unknown>[]) {
    await apiFetch("/producao/aplicacoes/lote", { method: "POST", body: JSON.stringify(linhas) });
    await recarregar();
    atualizarSugestoes();
    toast.success(
      linhas.length === 1
        ? "1 aplicação copiada no fim da gleba"
        : `${linhas.length} aplicações copiadas no fim da gleba`,
    );
  }
  return (
    <div className="grid-resp-lateral">
      <div
        className="sup sup--estatico"
        style={{ maxHeight: 700, overflow: "auto", padding: 0 }}
        aria-label="Glebas"
      >
        <div
          className="border-b border-[var(--sup-linha)] px-4 py-3.5"
          style={{
            position: "sticky",
            top: 0,
            background: "rgba(255,255,255,.94)",
            backdropFilter: "blur(10px)",
            zIndex: 2,
          }}
        >
          <h2 className="m-0 font-display texto-grande font-semibold text-ink">Glebas</h2>
          <p className="m-0 texto-pequeno text-ink-3">Escolha a gleba para lançar o receituário</p>
        </div>
        <LayoutGroup id="orcamento-glebas">
          <div className="p-1.5">
            {glebasFiltradas.map((g) => {
              const ativa = g.id === glebaAtual?.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGlebaSel(g.id)}
                  aria-pressed={ativa}
                  className={`relative block w-full cursor-pointer rounded-xl px-3 py-2.5 text-left transition-colors ${
                    ativa ? "" : "hover:bg-[rgba(28,25,23,.035)]"
                  }`}
                >
                  {ativa && (
                    <motion.span
                      layoutId="orcamento-gleba-cursor"
                      className="absolute inset-0 rounded-xl bg-accent-soft shadow-[inset_3px_0_0_var(--accent)]"
                      transition={MOLA}
                      aria-hidden
                    />
                  )}
                  <span className="relative flex items-baseline justify-between gap-2">
                    <span
                      className={`font-display text-[13px] font-bold ${ativa ? "text-accent-ink" : "text-ink"}`}
                    >
                      {g.codigo}
                    </span>
                    <span className="font-display text-[11px] tabular text-ink-3">
                      {compact(num(g.custo_total))}
                    </span>
                  </span>
                  <span className="relative mt-0.5 block text-[11px] text-ink-3">
                    {g.talhao ?? g.imovel}
                    {g.produtor_nome ? ` · ${g.produtor_nome}` : ""} · {fmt(g.area_ha, 1)} ha ·{" "}
                    {g.qtd_aplicacoes} itens
                  </span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {glebaAtual && (
          <Superficie
            titulo={`Gleba ${glebaAtual.codigo} — ${glebaAtual.talhao ?? glebaAtual.imovel}`}
            subtitulo={
              <>
                {glebaAtual.imovel}
                {glebaAtual.produtor_nome ? ` · ${glebaAtual.produtor_nome}` : ""} ·{" "}
                {fmt(glebaAtual.area_ha)} ha ({fmt(glebaAtual.area_alq)} alq) ·{" "}
                {glebaAtual.especie && glebaAtual.especie !== "0"
                  ? glebaAtual.especie
                  : "sem cultura"}{" "}
                {glebaAtual.cultivar && glebaAtual.cultivar !== "0"
                  ? `· ${glebaAtual.cultivar}`
                  : ""}
              </>
            }
            icone={<FlaskConical className="size-4" />}
            className="overflow-hidden"
            acoes={
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => setCopiando(true)}
                title="Copiar aplicações de outra gleba para esta"
              >
                <Copy className="size-3.5" aria-hidden />
                Copiar de outra gleba
              </Button>
            }
          >
            <div className="mb-3">
              <NumerosDetalhe
                itens={[
                  { rotulo: "Custo/ha", valor: `R$ ${fmt(glebaAtual.custo_ha)}` },
                  { rotulo: "Custo/alq", valor: `R$ ${fmt(glebaAtual.custo_alq)}` },
                  { rotulo: "Custo total", valor: `R$ ${fmt(glebaAtual.custo_total)}` },
                  { rotulo: "Passadas", valor: String(glebaAtual.passadas) },
                ]}
              />
            </div>
            <div className="-mx-4 -mb-3.5 border-t border-[var(--sup-linha)]">
              <Grade<Aplicacao>
                colunas={colAplicacoes}
                linhas={aplicacoesGleba}
                chaveLinha={(a) => a.id}
                obrigatorios={["nome_comercial"]}
                alturaMax={520}
                aoEditar={async (a, chave, texto) => {
                  const gravou = await gravarCelula(`/producao/aplicacoes/${a.id}`, chave, texto);
                  if (gravou) atualizarSugestoes();
                  return gravou;
                }}
                aoCriar={async (valores) => {
                  const criou = await criarLinha(
                    "/producao/aplicacoes",
                    { gleba_id: glebaAtual.id },
                    valores,
                  );
                  if (criou) atualizarSugestoes();
                  return criou;
                }}
                aoExcluir={async (a) => {
                  await excluirLinha(
                    `/producao/aplicacoes/${a.id}`,
                    `o lançamento de ${a.nome_comercial ?? "insumo"}`,
                  );
                  atualizarSugestoes();
                }}
                aoColar={async (matriz, coluna) => {
                  await colarBloco(
                    matriz,
                    coluna,
                    colAplicacoes as unknown as Coluna<never>[],
                    "/producao/aplicacoes/lote",
                    { gleba_id: glebaAtual.id },
                  );
                  atualizarSugestoes();
                }}
                vazio="Nenhum insumo nesta gleba. Digite na última linha ou cole o bloco da planilha."
                sugerir={(chave, texto) => sugestoesPara(referencias, chave, texto)}
                aoAceitarSugestao={(chave, valor) => {
                  // ingrediente, unidade, fornecedor e preço do último uso do produto;
                  // produto nunca usado não propõe nada
                  if (chave !== "nome_comercial") return undefined;
                  const uso = referencias?.produtos[normalizar(valor)];
                  const preco = uso?.precos[0];
                  return {
                    origem: uso?.nome_comercial ?? valor,
                    valores: propostaDoProduto(uso),
                    ...(preco ? { detalhes: { preco: origemDoUso(preco) } } : null),
                  };
                }}
                opcoesDaCelula={(chave, atuais) =>
                  chave === "preco" ? opcoesDePreco(referencias, atuais) : []
                }
                dependente={vencimentoNaGrade(vencimentos, hojeISO())}
              />
              <AjudaGrade
                sugestoes={!!referencias}
                extra="Preço/ha e Total saem de preço × dose × área — não se digita"
              />
            </div>
          </Superficie>
        )}
        {glebaAtual && safraId && (
          <CopiarAplicacoesDialog
            aberto={copiando}
            aoFechar={() => setCopiando(false)}
            destino={glebaAtual}
            safras={safras}
            safraAtualId={safraId}
            aoCopiar={copiarAplicacoes}
            vencimentos={vencimentos}
            erroVencimentos={erroSafraInteira as Error | undefined}
            referencias={referencias}
          />
        )}

        <Superficie
          titulo="Compromisso por fornecedor — safra inteira"
          subtitulo="O que a safra deve a cada empresa, somando todas as glebas"
          icone={<Truck className="size-4" />}
          className="overflow-hidden"
          indice={1}
        >
          <div className="rolagem-x -mx-4 -mb-3.5 border-t border-[var(--sup-linha)]">
            <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "var(--surface-sunk)" }}>
                  <th style={{ ...th, padding: "10px 16px" }}>Fornecedor</th>
                  <th style={{ ...th, textAlign: "right" }}>Itens</th>
                  <th style={{ ...th, textAlign: "right" }}>Valor</th>
                  <th style={{ ...th, padding: "10px 16px", width: "32%" }}>Participação</th>
                </tr>
              </thead>
              <tbody>
                {D.por_fornecedor.map((f, i) => (
                  <motion.tr
                    key={f.empresa}
                    className="tab-linha"
                    style={linhaStyle}
                    initial={i < 30 ? { opacity: 0 } : false}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.3, delay: Math.min(i, 30) * 0.02 }}
                  >
                    <td style={{ padding: "11px 16px", fontWeight: 600 }}>{f.empresa}</td>
                    <td
                      style={{
                        padding: "11px 10px",
                        textAlign: "right",
                        fontFamily: mono,
                        color: "var(--ink-3)",
                      }}
                    >
                      {f.itens}
                    </td>
                    <td style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}>
                      {fmt(f.valor)}
                    </td>
                    <td style={{ padding: "11px 16px" }}>
                      <div className="flex items-center gap-2.5">
                        <div className="min-w-[70px] flex-1">
                          <BarraProgresso
                            valor={custoTotal > 0 ? (f.valor / custoTotal) * 100 : 0}
                            altura={7}
                            rotulo={`Participação de ${f.empresa}`}
                          />
                        </div>
                        <span
                          className="w-[46px] shrink-0 text-right text-ink-2"
                          style={{ fontFamily: mono }}
                        >
                          {custoTotal > 0 ? `${((f.valor / custoTotal) * 100).toFixed(1)}%` : "—"}
                        </span>
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </Superficie>
      </div>
    </div>
  );
}
