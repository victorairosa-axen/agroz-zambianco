import { Fragment, useMemo, useState } from "react";
import {
  ChevronDown,
  CircleAlert,
  Link2,
  PackageSearch,
  Sprout,
  Tractor,
  Truck,
  Wallet,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { resumoAgricola, type LinhaAgricola, type PainelCompras } from "@/lib/estoque/compras";
import { nomeProduto } from "@/lib/estoque/ligacoes";
import { TODOS_PRODUTORES } from "@/lib/producao/produtores";
import { formatCurrency, formatDataBR } from "@/lib/utils";
import {
  BarraSelecao,
  EsqueletoTabela,
  KpiCartao,
  Paginacao,
  Selo,
  Superficie,
  type Tom,
} from "@/visual";
import {
  Aviso,
  AvisosGerais,
  ErroPainel,
  FiltroProdutor,
  LINHA,
  POR_PAGINA,
  ROTULO,
  TH,
  THEAD,
  fmtQtd,
  nomeDoDono,
  type AbaComprasProps,
} from "./comum";
import { FilaLigacoes } from "./FilaLigacoes";

const SITUACAO: Record<LinhaAgricola["situacao"], { texto: string; tom: Tom; dica: string }> = {
  tem_saldo: { texto: "Com saldo", tom: "ok", dica: "Comprou mais do que usou." },
  zerado: { texto: "Zerado", tom: "neutro", dica: "Tudo o que foi comprado já foi usado." },
  falta_nota: {
    texto: "Falta nota",
    tom: "error",
    dica: "Usou mais do que as notas mostram. Pode faltar uma compra.",
  },
  sem_nota: {
    texto: "Sem nota",
    tom: "warn",
    dica: "Aparece nas aplicações, mas nenhuma nota foi ligada a este produto.",
  },
  sem_quantidade: {
    texto: "Nota sem quantidade, conferir",
    tom: "warn",
    dica: "Uma nota veio com valor e quantidade 0. O valor está no comprado, mas não no custo médio nem no saldo.",
  },
};

type Visao = "todos" | LinhaAgricola["situacao"];

export function EstoqueAgricola({ painel, filtro, aoFiltrar }: AbaComprasProps) {
  const { data, error, mutate } = painel;
  const [visao, setVisao] = useState<Visao>("todos");
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(1);
  const [aberta, setAberta] = useState<string | null>(null);

  const linhas = useMemo(() => data?.agricola ?? [], [data]);
  const resumo = useMemo(() => resumoAgricola(linhas), [linhas]);
  const contagem = useMemo(() => {
    const c: Record<Visao, number> = {
      todos: linhas.length,
      tem_saldo: 0,
      zerado: 0,
      falta_nota: 0,
      sem_nota: 0,
      sem_quantidade: 0,
    };
    for (const l of linhas) c[l.situacao]++;
    return c;
  }, [linhas]);
  const visiveis = useMemo(() => {
    const termo = nomeProduto(busca);
    return linhas.filter(
      (l) =>
        (visao === "todos" || l.situacao === visao) &&
        (!termo || nomeProduto(l.produto).includes(termo)),
    );
  }, [linhas, visao, busca]);
  const paginaAtual = Math.min(pagina, Math.max(1, Math.ceil(visiveis.length / POR_PAGINA)));
  const naPagina = visiveis.slice((paginaAtual - 1) * POR_PAGINA, paginaAtual * POR_PAGINA);

  if (error && !data)
    return <ErroPainel mensagem={(error as Error).message} aoRepetir={() => void mutate()} />;

  const comProdutor = filtro.produtor === TODOS_PRODUTORES;
  const carregando = !data;
  const alternar = (chave: string) => setAberta((a) => (a === chave ? null : chave));

  return (
    <div className="space-y-4">
      <FiltroProdutor
        painel={data}
        filtro={filtro}
        aoFiltrar={(f) => {
          aoFiltrar(f);
          setPagina(1);
        }}
        comSafra
      />

      {data?.avisos.safras_sem_produtor.length ? (
        <Aviso titulo="O saldo pode estar maior que o real: não decida compra por ele">
          O que foi aplicado em glebas sem produtor não foi descontado. Um produto já usado pode
          aparecer aqui como saldo. Safras com glebas assim:{" "}
          {data.avisos.safras_sem_produtor.join(", ")}.
        </Aviso>
      ) : null}
      {data ? <AvisosGerais painel={data} /> : null}
      {filtro.safra ? (
        <Aviso tom="info" titulo="Comprado e saldo continuam somando todas as safras">
          A nota não diz para qual safra foi a compra. A lista mostra os produtos usados ou
          planejados na safra escolhida, com o uso dela em separado.
        </Aviso>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <KpiCartao
          rotulo="Comprado"
          valor={resumo.comprado}
          formato="moeda"
          icone={Wallet}
          apoio={<span className="hidden sm:inline">já sem as devoluções</span>}
          carregando={carregando}
          indice={0}
        />
        <KpiCartao
          rotulo="Usado"
          valor={resumo.usado}
          formato="moeda"
          icone={Tractor}
          apoio={<span className="hidden sm:inline">só o que tem nota ligada</span>}
          carregando={carregando}
          indice={1}
        />
        <KpiCartao
          rotulo="Saldo"
          valor={resumo.saldo}
          formato="moeda"
          icone={Sprout}
          apoio={<span className="hidden sm:inline">pelo custo médio das notas</span>}
          carregando={carregando}
          indice={2}
        />
        <KpiCartao
          rotulo="Notas a procurar"
          valor={resumo.falta_nota + resumo.sem_nota}
          formato="inteiro"
          icone={CircleAlert}
          apoio={
            <span className="hidden sm:inline">{`Além da nota: ${resumo.falta_nota} · Usado sem nota: ${resumo.sem_nota}`}</span>
          }
          carregando={carregando}
          indice={3}
        />
      </div>

      {carregando ? (
        <EsqueletoTabela linhas={6} colunas={6} rotulo="Carregando o estoque agrícola" />
      ) : (
        <>
          {data.a_ligar.length ? (
            <Aviso
              titulo={`Produtos comprados ainda sem ligação com o nome usado nas aplicações: ${data.a_ligar.length}`}
            >
              Enquanto não são ligados, a compra aparece com o nome da nota e o uso com o nome da
              aplicação, em linhas separadas. A ligação fica no fim desta página.
            </Aviso>
          ) : null}

          <FaltaEntregarLista painel={data} />

          <Superficie
            titulo="Produtos"
            subtitulo={`${visiveis.length} de ${linhas.length} linhas`}
            icone={<Sprout className="h-4 w-4" />}
            estatico
            className="overflow-hidden"
          >
            <div className="mb-3 grid gap-2 lg:flex lg:items-center lg:justify-between">
              <div className="-mx-1 overflow-x-auto px-1">
                <BarraSelecao<Visao>
                  tamanho="sm"
                  rotulo="Mostrar produtos"
                  ativa={visao}
                  aoTrocar={(v) => {
                    setVisao(v);
                    setPagina(1);
                  }}
                  opcoes={[
                    { id: "todos", rotulo: `Todos · ${contagem.todos}` },
                    { id: "tem_saldo", rotulo: `Com saldo · ${contagem.tem_saldo}` },
                    { id: "falta_nota", rotulo: `Falta nota · ${contagem.falta_nota}` },
                    { id: "sem_nota", rotulo: `Sem nota · ${contagem.sem_nota}` },
                    { id: "zerado", rotulo: `Zerado · ${contagem.zerado}` },
                    ...(contagem.sem_quantidade || visao === "sem_quantidade"
                      ? [
                          {
                            id: "sem_quantidade" as const,
                            rotulo: `Sem quantidade · ${contagem.sem_quantidade}`,
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
              <Input
                type="search"
                aria-label="Buscar produto"
                placeholder="Buscar produto"
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value);
                  setPagina(1);
                }}
                className="lg:w-60"
              />
            </div>

            {visiveis.length === 0 ? (
              <div className="vazio texto-corpo text-ink-3">
                <span className="vazio__icone" aria-hidden>
                  <PackageSearch className="h-5 w-5" />
                </span>
                Nenhum produto com os filtros atuais.
              </div>
            ) : (
              <>
                {/* Computador */}
                <div className="rolagem-x -mx-4 max-h-[70vh] overflow-auto max-md:hidden">
                  <table className="w-full min-w-[900px] texto-pequeno text-left">
                    <thead className={THEAD}>
                      <tr>
                        <th className={TH}>Produto</th>
                        {comProdutor ? <th className={TH}>Produtor</th> : null}
                        <th className={`${TH} text-right`}>Comprado</th>
                        <th className={`${TH} text-right`}>
                          {filtro.safra ? "Usado na safra" : "Usado"}
                        </th>
                        <th className={`${TH} text-right`}>
                          {filtro.safra ? "Planejado na safra" : "Planejado"}
                        </th>
                        <th className={`${TH} text-right`}>Saldo</th>
                        <th className={`${TH} text-center`}>Situação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {naPagina.map((l) => (
                        <Fragment key={l.chave}>
                          <tr className={LINHA}>
                            <td className="px-4 py-2.5">
                              <button
                                type="button"
                                aria-expanded={aberta === l.chave}
                                onClick={() => alternar(l.chave)}
                                className="flex items-center gap-1.5 text-left font-medium text-ink"
                              >
                                <ChevronDown
                                  className={`h-4 w-4 shrink-0 text-ink-3 transition-transform ${aberta === l.chave ? "" : "-rotate-90"}`}
                                  aria-hidden
                                />
                                {l.produto}
                              </button>
                              <Sinais linha={l} />
                            </td>
                            {comProdutor ? (
                              <td className="px-4 py-2.5 text-ink-2">
                                {nomeDoDono(data, l.produtor_id, l.matricula)}
                              </td>
                            ) : null}
                            <Numero
                              q={l.comprado}
                              v={l.movimentos.length ? l.comprado_valor : null}
                              un={l.unidade}
                            />
                            <Numero
                              q={filtro.safra ? l.usado_safra : l.usado}
                              v={emReais(filtro.safra ? l.usado_safra : l.usado, l)}
                              un={l.unidade}
                            />
                            <Numero
                              q={filtro.safra ? l.comprometido_safra : l.comprometido}
                              v={emReais(filtro.safra ? l.comprometido_safra : l.comprometido, l)}
                              un={l.unidade}
                            />
                            <Numero q={l.saldo} v={l.saldo_valor} un={l.unidade} forte />
                            <td className="px-4 py-2.5 text-center">
                              <SeloSituacao linha={l} />
                            </td>
                          </tr>
                          {aberta === l.chave ? (
                            <tr className="bg-surface-sunk">
                              <td colSpan={comProdutor ? 7 : 6} className="px-4 py-3">
                                <Detalhe linha={l} painel={data} />
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Celular */}
                <ul className="-mx-4 md:hidden">
                  {naPagina.map((l) => (
                    <li key={l.chave} className="border-t border-[var(--sup-linha)] px-4 py-3">
                      <button
                        type="button"
                        aria-expanded={aberta === l.chave}
                        onClick={() => alternar(l.chave)}
                        className="block w-full text-left"
                      >
                        <span className="flex items-start justify-between gap-2">
                          <span className="min-w-0 texto-corpo font-semibold text-ink">
                            {l.produto}
                          </span>
                          <span className="shrink-0">
                            <SeloSituacao linha={l} />
                          </span>
                        </span>
                        {comProdutor ? (
                          <span className="block texto-mini text-ink-3">
                            {nomeDoDono(data, l.produtor_id, l.matricula)}
                          </span>
                        ) : null}
                        <span className="mt-2 grid grid-cols-3 gap-2">
                          <Bloco
                            rotulo="Comprado"
                            q={l.comprado}
                            v={l.movimentos.length ? l.comprado_valor : null}
                            un={l.unidade}
                          />
                          <Bloco
                            rotulo={filtro.safra ? "Usado na safra" : "Usado"}
                            q={filtro.safra ? l.usado_safra : l.usado}
                            v={emReais(filtro.safra ? l.usado_safra : l.usado, l)}
                            un={l.unidade}
                          />
                          <Bloco
                            rotulo="Saldo"
                            q={l.saldo}
                            v={l.saldo_valor}
                            un={l.unidade}
                            forte
                          />
                        </span>
                        <span className="mt-1.5 flex items-center justify-between gap-2 texto-mini text-ink-3">
                          <span>
                            {(filtro.safra ? l.comprometido_safra : l.comprometido) > 0
                              ? `Planejado${filtro.safra ? " na safra" : ""}: ${fmtQtd(filtro.safra ? l.comprometido_safra : l.comprometido, l.unidade)}`
                              : "Nada planejado"}
                          </span>
                          <ChevronDown
                            className={`h-4 w-4 shrink-0 transition-transform ${aberta === l.chave ? "rotate-180" : ""}`}
                            aria-hidden
                          />
                        </span>
                      </button>
                      <Sinais linha={l} />
                      {aberta === l.chave ? (
                        <div className="mt-2 rounded-xl bg-surface-sunk p-3">
                          <Detalhe linha={l} painel={data} />
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <div className="mt-3">
                  <Paginacao
                    pagina={paginaAtual}
                    tamanho={POR_PAGINA}
                    total={visiveis.length}
                    aoMudarPagina={setPagina}
                    rotulo="Páginas de produtos"
                    item={["linha", "linhas"]}
                  />
                </div>
              </>
            )}
          </Superficie>

          <NotasDeLeitura painel={data} semQuantidade={resumo.sem_quantidade} />
          <FilaLigacoes painel={data} aoMudar={() => mutate()} />
        </>
      )}
    </div>
  );
}

const emReais = (q: number, l: LinhaAgricola) =>
  l.custo_medio === null ? null : q * l.custo_medio;

function SeloSituacao({ linha }: { linha: LinhaAgricola }) {
  const s = SITUACAO[linha.situacao];
  return (
    <Selo tom={s.tom} title={s.dica}>
      {s.texto}
    </Selo>
  );
}

/** Selos de conferência ao lado do nome. */
function Sinais({ linha: l }: { linha: LinhaAgricola }) {
  const temNota = l.movimentos.length > 0;
  if (!l.entrega_futura && !l.outra_unidade && !(temNota && l.ligacao !== "ligado")) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1 md:pl-[22px]">
      {l.entrega_futura ? (
        <Selo title="Produto faturado antes e entregue depois. Conta no estoque só a entrega.">
          Entrega de compra futura
        </Selo>
      ) : null}
      {l.outra_unidade ? (
        <Selo tom="warn" title="O mesmo produto aparece em outra unidade, em outra linha.">
          Também em outra unidade
        </Selo>
      ) : null}
      {temNota && l.ligacao === "a_ligar" ? (
        <Selo title="Nome da nota ainda não ligado a um produto da aplicação.">A ligar</Selo>
      ) : null}
      {temNota && l.ligacao === "sugerida" ? (
        <Selo
          tom="info"
          title="Ligado sozinho pelo nome ou pelo código. Confirme no fim da página."
        >
          Ligação sugerida
        </Selo>
      ) : null}
    </span>
  );
}

function Numero({ q, v, un, forte }: { q: number; v: number | null; un: string; forte?: boolean }) {
  return (
    <td className="px-4 py-2.5 text-right tabular whitespace-nowrap">
      <span
        className={`block ${forte ? "font-display font-semibold" : ""} ${q < -0.005 ? "text-error-strong" : "text-ink"}`}
      >
        {fmtQtd(q, un)}
      </span>
      <span className="block texto-mini text-ink-3">
        {v === null ? "sem preço" : formatCurrency(v)}
      </span>
    </td>
  );
}

function Bloco({
  rotulo,
  q,
  v,
  un,
  forte,
}: {
  rotulo: string;
  q: number;
  v: number | null;
  un: string;
  forte?: boolean;
}) {
  return (
    <span className="min-w-0">
      <span className={`block ${ROTULO}`}>{rotulo}</span>
      <span
        className={`block tabular texto-pequeno ${forte ? "font-semibold" : ""} ${q < -0.005 ? "text-error-strong" : "text-ink"}`}
      >
        {fmtQtd(q, un)}
      </span>
      <span className="block tabular texto-mini text-ink-3">
        {v === null ? "sem preço" : formatCurrency(v)}
      </span>
    </span>
  );
}

/** Faturado e ainda não entregue. Some quando não há nada em aberto. */
function FaltaEntregarLista({ painel }: { painel: PainelCompras }) {
  const abertas = painel.falta_entregar.filter((f) => f.situacao !== "entregue");
  const entregues = painel.falta_entregar.filter((f) => f.situacao === "entregue");
  if (!abertas.length) return null;
  return (
    <Superficie
      titulo="Falta entregar"
      subtitulo="Já faturado pela CAPAL, sem nota de entrega. Não está no comprado nem no saldo."
      icone={<Truck className="h-4 w-4" />}
      estatico
    >
      <ul>
        {abertas.map((f) => (
          <li
            key={f.chave}
            className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 border-t border-[var(--sup-linha)] py-2.5 first:border-t-0"
          >
            <span className="min-w-0 flex-1 basis-56">
              <span className="block texto-pequeno font-medium text-ink">{f.produto}</span>
              <span className="block texto-mini text-ink-3">
                {f.produtor_id
                  ? `${nomeDoDono(painel, f.produtor_id, null)} · matrícula ${f.matricula}`
                  : nomeDoDono(painel, null, f.matricula)}
              </span>
              <span className="block texto-mini text-ink-2 tabular">
                Faturado {fmtQtd(f.faturado, f.unidade)} · Entregue {fmtQtd(f.entregue, f.unidade)}
              </span>
            </span>
            {f.situacao === "falta" ? (
              <span className="text-right tabular whitespace-nowrap">
                <span className="block texto-pequeno font-semibold text-ink">
                  {fmtQtd(f.falta, f.unidade)}
                </span>
                <span className="block texto-mini text-ink-3">{formatCurrency(f.falta_valor)}</span>
              </span>
            ) : (
              <span className="grid justify-items-start gap-1 sm:justify-items-end">
                <Selo tom="warn">Conferir</Selo>
                <span className="block texto-mini text-ink-2">
                  {f.falta < 0
                    ? "Entregue mais do que o faturado que está aqui."
                    : "As notas de faturamento e entrega não fecham."}
                </span>
              </span>
            )}
          </li>
        ))}
      </ul>
      {entregues.length ? (
        <p className="border-t border-[var(--sup-linha)] pt-2.5 texto-mini text-ink-3">
          Já entregue por completo: {[...new Set(entregues.map((f) => f.produto))].join(", ")}.
        </p>
      ) : null}
    </Superficie>
  );
}

/** De onde veio o comprado: as notas, uma a uma. */
function Detalhe({ linha: l, painel }: { linha: LinhaAgricola; painel: PainelCompras }) {
  if (!l.movimentos.length)
    return (
      <p className="texto-mini text-ink-2">
        Nenhuma nota ligada a este produto. Se a compra foi em outra empresa, lance em Notas
        manuais. Se veio da CAPAL com outro nome, faça a ligação no fim desta página.
      </p>
    );
  return (
    <div className="space-y-2">
      {l.valor_sem_quantidade ? (
        <p className="texto-mini font-medium text-ink">
          {formatCurrency(l.valor_sem_quantidade)} vieram em nota com quantidade 0. O valor está no
          comprado, mas não no custo médio nem no saldo. Confira a quantidade na nota.
        </p>
      ) : null}
      {l.saldo < -0.005 ? (
        <p className="texto-mini font-medium text-error-strong">
          Usou {fmtQtd(-l.saldo, l.unidade)} a mais do que as notas mostram.
        </p>
      ) : null}
      <p className="texto-mini text-ink-3">
        {l.custo_medio === null
          ? "Sem custo médio."
          : `Custo médio de ${formatCurrency(l.custo_medio)} por ${l.unidade}.`}
        {l.devolvido > 0 ? ` Devolvido: ${fmtQtd(l.devolvido, l.unidade)}.` : ""}
      </p>
      <ul className="space-y-1.5">
        {l.movimentos.map((m) => (
          <li
            key={m.id}
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 texto-mini"
          >
            <span className="min-w-0 text-ink-2">
              <span className="tabular">{formatDataBR(m.data)}</span> · nota{" "}
              {m.numero ?? "sem número"} · {m.descricao} · {m.fornecedor}
              {m.tipo !== "Compra" ? ` · ${m.tipo}` : ""}
              {m.origem === "manual" && painel.avisos.notas_repetidas.includes(m.id)
                ? " · mesmo número de uma nota da CAPAL"
                : ""}
            </span>
            <span className="tabular whitespace-nowrap text-ink">
              {m.quantidade === 0 ? "sem quantidade" : fmtQtd(m.quantidade, m.unidade)} ·{" "}
              {formatCurrency(m.valor)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** O que pode deixar o saldo errado, em frases curtas. */
function NotasDeLeitura({
  painel,
  semQuantidade,
}: {
  painel: PainelCompras;
  semQuantidade: number;
}) {
  const a = painel.avisos;
  return (
    <Superficie
      titulo="Antes de confiar no saldo"
      subtitulo="O que pode faltar nesta conta"
      icone={<Link2 className="h-4 w-4" />}
      estatico
    >
      <ul className="list-disc space-y-1.5 pl-5 texto-pequeno text-ink-2">
        {a.primeira_compra.length ? (
          <li>
            Primeira compra da CAPAL que está no sistema. O que foi comprado antes, ou em outra
            empresa sem nota lançada, não entra na conta:{" "}
            {a.primeira_compra
              .map(
                (p) =>
                  `${p.produtor_id ? nomeDoDono(painel, p.produtor_id, null) : `matrícula ${p.matricula}`} desde ${formatDataBR(p.data)}`,
              )
              .join("; ")}
            .
          </li>
        ) : null}
        {a.safras_sem_produtor.length ? (
          <li>
            Safras com gleba sem produtor: {a.safras_sem_produtor.join(", ")}. O que foi aplicado
            nessas glebas não saiu do saldo.
          </li>
        ) : null}
        {semQuantidade ? (
          <li>
            Notas com valor e quantidade 0: {formatCurrency(semQuantidade)}. Estão no comprado, mas
            não no custo médio nem no saldo.
          </li>
        ) : null}
        {a.planejadas_vencidas ? (
          <li>
            Aplicações planejadas com a data já passada, ainda sem baixa: {a.planejadas_vencidas}.
          </li>
        ) : null}
        {a.aplicacoes_sem_dose ? (
          <li>Aplicações sem dose, que não deram baixa: {a.aplicacoes_sem_dose}.</li>
        ) : null}
        {a.aplicacoes_sem_produto ? (
          <li>Aplicações sem o nome do produto: {a.aplicacoes_sem_produto}.</li>
        ) : null}
        {a.matriculas_sem_produtor.length ? (
          <li>
            Matrículas sem produtor ligado: {a.matriculas_sem_produtor.join(", ")}. As compras delas
            aparecem separadas.
          </li>
        ) : null}
        <li>Produto em litro e em quilo não se misturam: cada unidade tem a sua linha.</li>
      </ul>
    </Superficie>
  );
}
