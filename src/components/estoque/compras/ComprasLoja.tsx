import { useMemo, useState } from "react";
import { Beef, Fuel, Gift, ShoppingCart, Store } from "lucide-react";
import { resumoLoja, type ItemLoja } from "@/lib/estoque/compras";
import { CATEGORIAS_LOJA, type CategoriaLoja } from "@/lib/estoque/regras";
import { formatCurrency, formatDataBR } from "@/lib/utils";
import { EsqueletoTabela, KpiCartao, Paginacao, RankingBarras, Selo, Superficie } from "@/visual";
import {
  AvisosGerais,
  ErroPainel,
  FiltroProdutor,
  LINHA,
  POR_PAGINA,
  ROTULO,
  SEL,
  TH,
  THEAD,
  fmtQtd,
  nomeDoDono,
  nomeDoMes,
  type AbaComprasProps,
} from "./comum";

type Tipo = CategoriaLoja | "combustivel" | "brinde";
const TODOS_MESES = "todos";

const tipoDoItem = (i: ItemLoja): Tipo => (i.tipo === "loja" ? (i.categoria ?? "outros") : i.tipo);
const rotuloDoTipo = (t: Tipo): string =>
  t === "combustivel"
    ? "Combustível"
    : t === "brinde"
      ? "Brinde"
      : (CATEGORIAS_LOJA.find((c) => c.id === t)?.rotulo ?? "Outros da loja");

export function ComprasLoja({ painel, filtro, aoFiltrar }: AbaComprasProps) {
  const { data, error, mutate } = painel;
  const [mesEscolhido, setMes] = useState<string | null>(null);
  const [tipo, setTipo] = useState<Tipo | null>(null);
  const [pagina, setPagina] = useState(1);

  const itens = useMemo(() => data?.loja ?? [], [data]);
  const meses = useMemo(() => [...new Set(itens.map((i) => i.mes))].sort().reverse(), [itens]);
  // abre no mês mais recente com compra; mês que sumiu com o filtro volta para ele
  const mes =
    mesEscolhido === TODOS_MESES || (mesEscolhido !== null && meses.includes(mesEscolhido))
      ? mesEscolhido
      : (meses[0] ?? TODOS_MESES);
  const doMes = useMemo(
    () => (mes === TODOS_MESES ? itens : itens.filter((i) => i.mes === mes)),
    [itens, mes],
  );
  const resumo = useMemo(() => resumoLoja(doMes), [doMes]);
  const geral = useMemo(() => resumoLoja(itens), [itens]);
  const lista = useMemo(
    () => (tipo ? doMes.filter((i) => tipoDoItem(i) === tipo) : doMes),
    [doMes, tipo],
  );
  const paginaAtual = Math.min(pagina, Math.max(1, Math.ceil(lista.length / POR_PAGINA)));
  const naPagina = lista.slice((paginaAtual - 1) * POR_PAGINA, paginaAtual * POR_PAGINA);

  if (error && !data)
    return <ErroPainel mensagem={(error as Error).message} aoRepetir={() => void mutate()} />;

  const carregando = !data;
  const trocarMes = (m: string) => {
    setMes(m);
    setTipo(null);
    setPagina(1);
  };
  const trocarTipo = (t: Tipo) => {
    setTipo((a) => (a === t ? null : t));
    setPagina(1);
  };
  const periodo = mes === TODOS_MESES ? "todos os meses" : nomeDoMes(mes);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:flex sm:flex-wrap sm:items-end">
        <FiltroProdutor
          painel={data}
          filtro={filtro}
          aoFiltrar={(f) => {
            aoFiltrar(f);
            setPagina(1);
          }}
        />
        <label className="block space-y-1 sm:w-48">
          <span className={ROTULO}>Mês</span>
          <select className={SEL} value={mes} onChange={(e) => trocarMes(e.target.value)}>
            {meses.map((m) => (
              <option key={m} value={m}>
                {nomeDoMes(m)}
              </option>
            ))}
            <option value={TODOS_MESES}>Todos os meses</option>
          </select>
        </label>
      </div>

      {data ? <AvisosGerais painel={data} /> : null}

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <KpiCartao
          rotulo="Gasto na loja"
          valor={resumo.total}
          formato="moeda"
          icone={ShoppingCart}
          apoio={<span className="hidden sm:inline">{periodo}</span>}
          carregando={carregando}
          indice={0}
        />
        <KpiCartao
          rotulo="Com os animais"
          valor={resumo.criacao}
          formato="moeda"
          icone={Beef}
          apoio={<span className="hidden sm:inline">ração e veterinária</span>}
          carregando={carregando}
          indice={1}
        />
        <KpiCartao
          rotulo="Combustível"
          valor={resumo.combustivel}
          formato="moeda"
          icone={Fuel}
          apoio={<span className="hidden sm:inline">à parte, fora da Frota</span>}
          carregando={carregando}
          indice={2}
        />
        <KpiCartao
          rotulo="Brindes"
          valor={resumo.brinde}
          formato="moeda"
          icone={Gift}
          apoio={<span className="hidden sm:inline">à parte, não é gasto</span>}
          carregando={carregando}
          indice={3}
        />
      </div>

      {carregando ? (
        <EsqueletoTabela linhas={6} colunas={5} rotulo="Carregando as compras da loja" />
      ) : itens.length === 0 ? (
        <div className="sup sup--estatico vazio">
          <span className="vazio__icone" aria-hidden>
            <Store className="h-5 w-5" />
          </span>
          <p className="texto-corpo font-medium text-ink-2">
            Nenhuma compra de loja para este produtor.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Superficie
              titulo={`Gasto por categoria, ${periodo}`}
              subtitulo="Toque em uma categoria para ver só os itens dela. A CAPAL não manda o nome da categoria: ela sai do código do item."
              icone={<ShoppingCart className="h-4 w-4" />}
              estatico
            >
              {resumo.categorias.length ? (
                <RankingBarras
                  itens={[...resumo.categorias]
                    .sort((a, b) => b.total - a.total)
                    .map((c) => ({
                      id: c.id,
                      rotulo: c.rotulo,
                      valor: c.total,
                      apoio: c.criacao ? "Animais" : undefined,
                    }))}
                  rotulo="Gasto por categoria"
                  formatar={formatCurrency}
                  aoClicar={(i) => trocarTipo(i.id as Tipo)}
                  selecionado={tipo}
                  dicaClique={(i) => `Ver itens de ${i.rotulo}`}
                />
              ) : (
                <p className="py-6 text-center texto-pequeno text-ink-3">
                  Só combustível ou brinde neste mês.
                </p>
              )}
            </Superficie>

            <Superficie
              titulo="Mês a mês"
              subtitulo="Sem combustível e sem brinde"
              icone={<Store className="h-4 w-4" />}
              estatico
              className="overflow-hidden"
            >
              <div className="rolagem-x -mx-4 -mb-3.5 overflow-auto">
                <table className="w-full texto-pequeno text-left">
                  <thead className={THEAD}>
                    <tr>
                      <th className={`${TH} max-sm:px-3`}>Mês</th>
                      <th className={`${TH} text-right max-sm:px-2`}>Animais</th>
                      <th className={`${TH} text-right max-sm:px-2`}>Outros</th>
                      <th className={`${TH} text-right max-sm:px-3`}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {geral.meses.map((m) => {
                      const animais = geral.categorias
                        .filter((c) => c.criacao)
                        .reduce((t, c) => t + (c.por_mes[m] ?? 0), 0);
                      const total = geral.total_mes[m] ?? 0;
                      return (
                        <tr key={m} className={LINHA}>
                          <td className="px-3 py-2.5 whitespace-nowrap sm:px-4">
                            <button
                              type="button"
                              onClick={() => trocarMes(m)}
                              className={`underline-offset-2 hover:underline ${m === mes ? "font-bold text-accent-ink" : "font-medium text-ink"}`}
                            >
                              {nomeDoMes(m)}
                            </button>
                          </td>
                          <Celula v={animais} />
                          <Celula v={total - animais} />
                          <Celula v={total} forte />
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Superficie>
          </div>

          <Superficie
            titulo={tipo ? `Itens de ${rotuloDoTipo(tipo)}` : "Itens comprados"}
            subtitulo={`${lista.length} itens, ${periodo}`}
            icone={<Store className="h-4 w-4" />}
            acoes={
              <select
                aria-label="Categoria"
                className={`${SEL} h-9 max-w-32 sm:w-44 sm:max-w-none`}
                value={tipo ?? ""}
                onChange={(e) => {
                  setTipo((e.target.value || null) as Tipo | null);
                  setPagina(1);
                }}
              >
                <option value="">Todas</option>
                {[...new Set(doMes.map(tipoDoItem))].map((t) => (
                  <option key={t} value={t}>
                    {rotuloDoTipo(t)}
                  </option>
                ))}
              </select>
            }
            estatico
            className="overflow-hidden"
          >
            <div className="rolagem-x -mx-4 max-h-[70vh] overflow-auto max-md:hidden">
              <table className="w-full min-w-[820px] texto-pequeno text-left">
                <thead className={THEAD}>
                  <tr>
                    <th className={TH}>Data</th>
                    <th className={TH}>Item</th>
                    <th className={TH}>Categoria</th>
                    <th className={TH}>Produtor</th>
                    <th className={`${TH} text-right`}>Quantidade</th>
                    <th className={`${TH} text-right`}>Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {naPagina.map((i) => (
                    <tr key={i.id} className={LINHA}>
                      <td className="px-4 py-2.5 tabular texto-mini text-ink-3">
                        {formatDataBR(i.data)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="block font-medium text-ink">{i.descricao}</span>
                        <span className="block texto-mini text-ink-3">
                          Nota {i.numero ?? "sem número"} · {i.fornecedor}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <SeloTipo item={i} />
                      </td>
                      <td className="px-4 py-2.5 text-ink-2">
                        {nomeDoDono(data, i.produtor_id, i.matricula)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular text-ink">
                        {fmtQtd(i.quantidade, i.unidade)}
                      </td>
                      <Celula v={i.valor} forte />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="-mx-4 md:hidden">
              {naPagina.map((i) => (
                <li key={i.id} className="border-t border-[var(--sup-linha)] px-4 py-3">
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0 texto-pequeno font-semibold text-ink">
                      {i.descricao}
                    </span>
                    <span
                      className={`shrink-0 tabular texto-pequeno font-semibold ${i.valor < 0 ? "text-error-strong" : "text-ink"}`}
                    >
                      {formatCurrency(i.valor)}
                    </span>
                  </span>
                  <span className="mt-0.5 block texto-mini text-ink-3">
                    {formatDataBR(i.data)} · {fmtQtd(i.quantidade, i.unidade)} · nota{" "}
                    {i.numero ?? "sem número"} · {i.fornecedor}
                  </span>
                  <span className="mt-0.5 block texto-mini text-ink-2">
                    {nomeDoDono(data, i.produtor_id, i.matricula)}
                  </span>
                  <span className="mt-1 block">
                    <SeloTipo item={i} />
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3">
              <Paginacao
                pagina={paginaAtual}
                tamanho={POR_PAGINA}
                total={lista.length}
                aoMudarPagina={setPagina}
                rotulo="Páginas de itens da loja"
              />
            </div>
          </Superficie>
        </>
      )}
    </div>
  );
}

function SeloTipo({ item }: { item: ItemLoja }) {
  const t = tipoDoItem(item);
  const animais = CATEGORIAS_LOJA.some((c) => c.id === t && c.criacao);
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Selo tom={animais ? "accent" : t === "combustivel" || t === "brinde" ? "info" : "neutro"}>
        {rotuloDoTipo(t)}
      </Selo>
      {item.devolucao ? <Selo tom="warn">Devolução</Selo> : null}
    </span>
  );
}

function Celula({ v, forte }: { v: number; forte?: boolean }) {
  return (
    <td
      className={`py-2.5 text-right tabular whitespace-nowrap max-sm:texto-mini sm:px-4 ${forte ? "px-3 font-display font-semibold" : "px-2"} ${v < 0 ? "text-error-strong" : "text-ink"}`}
    >
      {formatCurrency(v)}
    </td>
  );
}
