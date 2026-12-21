/** Estoque a partir das compras da CAPAL e das notas lançadas à mão.
 *
 *  Agrícola: por produtor e produto, comprado − usado = saldo; o planejado aparece
 *  à parte. Loja: só o gasto por mês e categoria, sem baixa.
 *  Sem servidor nem React: o servidor lê as linhas e chama `montarCompras`. */

import { SEM_PRODUTOR, TODOS_PRODUTORES, type Produtor } from "@/lib/producao/produtores";
import {
  Ligador,
  nomeLimpo,
  porNome,
  sugerir,
  type Candidato,
  type EstadoLigacao,
  type Ligacao,
  type ProdutoRef,
} from "./ligacoes";
import { numeroDaNota, type NotaManual } from "./notas";
import {
  CATEGORIAS_LOJA,
  NATUREZAS,
  categoriaDoGrupo,
  classificar,
  foiUsada,
  unidadeBase,
  unidadeOrigem,
  type CategoriaLoja,
  type Destino,
} from "./regras";

// ---------- o que o servidor lê ----------

export interface PosicaoCompra {
  id: string;
  matricula: string;
  numero: string | null;
  data_referencia: string | null;
  produto: string | null;
  quantidade: number | string | null;
  unidade: string | null;
  valor: number | string | null;
  dados: Record<string, unknown> | null;
}

export interface AplicacaoUso {
  produtor_id: string | null;
  safra_id: string;
  nome_comercial: string | null;
  unidade_medida: string | null;
  dose_ha: number | string | null;
  area_ha: number | string | null;
  preco: number | string | null;
  status: string | null;
  data_aplicacao: string | null;
}

export interface SafraRef {
  id: string;
  codigo: string;
}

/** Situação da matrícula em Ajustes › Contas CAPAL. */
export interface ContaCapalRef {
  matricula: string;
  ativa: boolean;
}

export interface EntradaCompras {
  posicoes: readonly PosicaoCompra[];
  contas: readonly ContaCapalRef[];
  /** Todas, também as de gleba sem produtor: essas não dão baixa e viram aviso. */
  aplicacoes: readonly AplicacaoUso[];
  produtores: readonly Produtor[];
  safras: readonly SafraRef[];
  notas: readonly NotaManual[];
  ligacoes: readonly Ligacao[];
  /** Dia de hoje, "AAAA-MM-DD". */
  hoje: string;
  /** As tabelas novas ainda não existem no banco. */
  migracaoPendente: boolean;
}

export interface FiltroCompras {
  /** id do produtor, "sem" ou "todos". */
  produtor: string;
  /** id da safra ou "" para todas. */
  safra: string;
}

// ---------- o que a tela recebe ----------

export interface MovimentoCompra {
  id: string;
  origem: "capal" | "manual";
  data: string | null;
  numero: string | null;
  descricao: string;
  quantidade: number;
  unidade: string;
  valor: number;
  tipo: string;
  fornecedor: string;
}

export interface LinhaAgricola {
  chave: string;
  produtor_id: string | null;
  /** Só quando a matrícula não tem produtor ligado. */
  matricula: string | null;
  produto: string;
  unidade: string;
  /** Já com as devoluções descontadas. */
  comprado: number;
  devolvido: number;
  comprado_valor: number;
  /** Custo médio das notas do próprio produtor; null sem nota. */
  custo_medio: number | null;
  usado: number;
  usado_valor: number | null;
  comprometido: number;
  comprometido_valor: number | null;
  /** Só da safra escolhida (igual ao total quando são todas). */
  usado_safra: number;
  comprometido_safra: number;
  /** comprado − usado, em todas as safras. */
  saldo: number;
  saldo_valor: number | null;
  /** "sem_quantidade": há nota com valor e quantidade 0, então o saldo não fecha. */
  situacao: "tem_saldo" | "zerado" | "falta_nota" | "sem_nota" | "sem_quantidade";
  /** R$ dessas notas: está no comprado e fica fora do custo médio e do saldo. */
  valor_sem_quantidade: number;
  ligacao: EstadoLigacao;
  /** O mesmo produto aparece em outra unidade: as contas não se misturam. */
  outra_unidade: boolean;
  entrega_futura: boolean;
  movimentos: MovimentoCompra[];
}

/** Compra faturada para entrega futura (5.922) menos o que já foi entregue (5.117). */
export interface FaltaEntregar {
  chave: string;
  matricula: string;
  produtor_id: string | null;
  produto: string;
  unidade: string;
  faturado: number;
  faturado_valor: number;
  entregue: number;
  entregue_valor: number;
  falta: number;
  falta_valor: number;
  /** "conferir": as notas não fecham (entregou mais do que faturou, ou nota sem quantidade). */
  situacao: "falta" | "entregue" | "conferir";
}

export interface ItemLoja {
  id: string;
  origem: "capal" | "manual";
  produtor_id: string | null;
  matricula: string | null;
  mes: string;
  data: string | null;
  numero: string | null;
  descricao: string;
  quantidade: number;
  unidade: string;
  valor: number;
  devolucao: boolean;
  tipo: "loja" | "combustivel" | "brinde";
  categoria: CategoriaLoja | null;
  fornecedor: string;
}

/** Um por código e unidade da nota: o fator de uma unidade não serve para a outra. */
export interface ItemALigar {
  codigo: string;
  descricao: string;
  /** Unidade da nota e o que ela vale no estoque. */
  unidade: string;
  unidade_base: string;
  fator_base: number;
  /** Como a conta usa hoje: em que unidade entra e quanto 1 da nota vale nela. */
  unidade_estoque: string;
  fator: number;
  quantidade: number;
  valor: number;
  preco_medio: number | null;
  estado: EstadoLigacao;
  /** Produto a que está ligado (ou a sugestão que já conta). */
  produto: string | null;
  ligacao_id: string | null;
  candidatos: Candidato[];
}

export interface UsadoSemNota {
  nome: string;
  unidade: string;
  quantidade: number;
  candidatos: Candidato[];
}

export interface Avisos {
  natureza_desconhecida: {
    natureza: string;
    numero: string | null;
    data: string | null;
    descricao: string;
    valor: number;
  }[];
  aplicacoes_sem_produto: number;
  aplicacoes_sem_dose: number;
  /** Continua "planejado" com a data já passada: não deu baixa. */
  planejadas_vencidas: number;
  matriculas_sem_produtor: string[];
  /** Safras com produto já aplicado em gleba sem produtor: esse uso não saiu do saldo. */
  safras_sem_produtor: string[];
  /** Conta desativada (ou removida) e sem produtor: as compras não entram em nenhuma conta. */
  matriculas_fora: { matricula: string; itens: number }[];
  /** Primeira compra coletada por produtor: antes dela pode faltar nota. */
  primeira_compra: { produtor_id: string | null; matricula: string; data: string }[];
  /** Nota lançada à mão com número igual ao de uma nota da CAPAL. */
  notas_repetidas: string[];
}

export interface PainelCompras {
  migracao_pendente: boolean;
  filtro: FiltroCompras;
  produtores: Produtor[];
  safras: SafraRef[];
  agricola: LinhaAgricola[];
  /** À parte do comprado e do saldo. */
  falta_entregar: FaltaEntregar[];
  loja: ItemLoja[];
  notas: NotaManual[];
  a_ligar: ItemALigar[];
  ligados: ItemALigar[];
  usados_sem_nota: UsadoSemNota[];
  nomes_ligados: Ligacao[];
  /** Produtos já conhecidos, para escolher na ligação e na nota manual. */
  produtos: ProdutoRef[];
  /** número normalizado → onde apareceu, para avisar na digitação. */
  numeros_capal: Record<string, { produtor_id: string | null; data: string | null }>;
  avisos: Avisos;
  /** Quantos itens da CAPAL foram para cada destino, sem os de `matriculas_fora`. */
  controle: Record<Destino | "total", number>;
}

// ---------- contas ----------

const n = (v: unknown): number => Number(v ?? 0) || 0;
const arred = (v: number, casas = 4) => {
  const f = 10 ** casas;
  return Math.round((v + Number.EPSILON) * f) / f || 0;
};
const txt = (v: unknown): string => String(v ?? "").trim();
const FOLGA = 0.005;

/** "0" e vazio não são nome de produto (há linhas assim na grade). */
const temNome = (v: unknown) => !["", "0"].includes(txt(v));

interface CompraLida {
  p: PosicaoCompra;
  produtorId: string | null;
  natureza: string;
  grupo: string;
  codigo: string;
  descricao: string;
  quantidade: number;
  valor: number;
  destino: Destino;
  sinal: 1 | -1;
}

function lerCompra(p: PosicaoCompra, porMatricula: Map<string, string>): CompraLida {
  const d = p.dados ?? {};
  const natureza = txt(d["natOper"]);
  const grupo = txt(d["codGrItemMat"]);
  return {
    p,
    // vem do cadastro: matrícula nova ligada a um produtor entra sem mexer no código
    produtorId: porMatricula.get(txt(p.matricula)) ?? null,
    natureza,
    grupo,
    codigo: txt(d["codItem"]),
    descricao: txt(d["descrItem"] ?? p.produto),
    quantidade: Math.abs(n(p.quantidade)),
    valor: Math.abs(n(p.valor)),
    ...classificar(natureza, grupo),
  };
}

interface Acumulado {
  linha: LinhaAgricola;
  entrouQtd: number;
  entrouValor: number;
}

export function montarCompras(e: EntradaCompras, filtro: FiltroCompras): PainelCompras {
  const porMatricula = new Map(
    e.produtores
      .filter((p) => txt(p.matricula_capal))
      .map((p) => [txt(p.matricula_capal), p.id] as const),
  );
  const ativas = new Set(e.contas.filter((c) => c.ativa).map((c) => txt(c.matricula)));
  // com produtor ligado continua contando: pausar a coleta não pode zerar o estoque dele
  const fora = (c: CompraLida) => !c.produtorId && !ativas.has(txt(c.p.matricula));
  const lidas = e.posicoes.map((p) => lerCompra(p, porMatricula));
  const compras = lidas.filter((c) => !fora(c));
  // sem produtor na gleba não há de quem descontar
  const aplicacoes = e.aplicacoes.filter((a) => a.produtor_id);
  const comNome = aplicacoes.filter((a) => temNome(a.nome_comercial));
  const ligador = new Ligador(
    e.ligacoes,
    comNome.map((a) => ({ nome: a.nome_comercial, unidade: a.unidade_medida })),
  );

  const passa = (produtorId: string | null) =>
    filtro.produtor === TODOS_PRODUTORES ||
    (filtro.produtor === SEM_PRODUTOR ? !produtorId : produtorId === filtro.produtor);

  // ---------- agrícola: uma linha por produtor × produto × unidade ----------
  const grupos = new Map<string, Acumulado>();
  const linhaDe = (
    produtorId: string | null,
    matricula: string | null,
    produto: string,
    unidade: string,
  ): Acumulado => {
    const dono = produtorId ?? (matricula ? `mat:${matricula}` : "sem");
    const chave = `${dono}|${nomeLimpo(produto) || produto}|${unidade}`;
    let g = grupos.get(chave);
    if (!g) {
      g = {
        entrouQtd: 0,
        entrouValor: 0,
        linha: {
          chave,
          produtor_id: produtorId,
          matricula: produtorId ? null : matricula,
          produto,
          unidade,
          comprado: 0,
          devolvido: 0,
          comprado_valor: 0,
          custo_medio: null,
          usado: 0,
          usado_valor: null,
          comprometido: 0,
          comprometido_valor: null,
          usado_safra: 0,
          comprometido_safra: 0,
          saldo: 0,
          saldo_valor: null,
          situacao: "zerado",
          valor_sem_quantidade: 0,
          ligacao: "a_ligar",
          outra_unidade: false,
          entrega_futura: false,
          movimentos: [],
        },
      };
      grupos.set(chave, g);
    }
    return g;
  };
  const melhorLigacao = (a: EstadoLigacao, b: EstadoLigacao): EstadoLigacao =>
    a === "ligado" || b === "ligado" ? "ligado" : a === "sugerida" ? a : b;

  const entrar = (g: Acumulado, quantidade: number, valor: number, sinal: 1 | -1) => {
    g.linha.comprado += sinal * quantidade;
    g.linha.comprado_valor += sinal * valor;
    if (quantidade === 0) {
      // valor sem quantidade encareceria a compra dos outros: fica fora do custo médio
      g.linha.valor_sem_quantidade += sinal * valor;
      return;
    }
    if (sinal > 0) {
      g.entrouQtd += quantidade;
      g.entrouValor += valor;
    } else g.linha.devolvido += quantidade;
  };

  for (const c of compras) {
    if (c.destino !== "agricola" || !passa(c.produtorId)) continue;
    const r = ligador.daCapal(c.codigo, c.descricao, c.p.unidade, c.quantidade);
    const g = linhaDe(c.produtorId, txt(c.p.matricula), r.produto, r.unidade);
    entrar(g, r.quantidade, c.valor, c.sinal);
    g.linha.ligacao = melhorLigacao(g.linha.ligacao, r.estado);
    if (NATUREZAS[c.natureza]?.efeito === "entrega_futura") g.linha.entrega_futura = true;
    g.linha.movimentos.push({
      id: c.p.id,
      origem: "capal",
      data: c.p.data_referencia,
      numero: c.p.numero,
      descricao: c.descricao,
      quantidade: c.sinal * c.quantidade,
      unidade: txt(c.p.unidade),
      valor: c.sinal * c.valor,
      tipo: NATUREZAS[c.natureza]?.rotulo ?? c.natureza,
      fornecedor: "CAPAL",
    });
  }
  const usados = new Set(
    comNome.map((a) => nomeLimpo(ligador.doNome(a.nome_comercial, a.unidade_medida, 0).produto)),
  );
  for (const m of e.notas) {
    if (m.destino !== "agricola" || !passa(m.produtor_id)) continue;
    const r = ligador.doNome(m.produto, m.unidade, n(m.quantidade));
    const g = linhaDe(m.produtor_id, null, r.produto, r.unidade);
    entrar(g, r.quantidade, n(m.valor), 1);
    // o nome foi escolhido por quem lançou: igual ao da aplicação já é a ligação
    if (usados.has(nomeLimpo(r.produto))) g.linha.ligacao = "ligado";
    g.linha.movimentos.push({
      id: m.id,
      origem: "manual",
      data: m.data,
      numero: m.numero,
      descricao: m.produto,
      quantidade: n(m.quantidade),
      unidade: m.unidade,
      valor: n(m.valor),
      tipo: "Nota manual",
      fornecedor: m.fornecedor,
    });
  }

  // ---------- baixa pelas aplicações ----------
  let semDose = 0;
  let vencidas = 0;
  const totalUsado = new Map<string, { nome: string; unidade: string; quantidade: number }>();
  for (const a of aplicacoes) {
    if (!passa(a.produtor_id)) continue;
    const quantidade = n(a.dose_ha) * n(a.area_ha);
    if (!temNome(a.nome_comercial)) continue;
    const usada = foiUsada(a.status);
    if (!usada && a.data_aplicacao && a.data_aplicacao > "2000-01-01" && a.data_aplicacao < e.hoje)
      vencidas++;
    if (quantidade <= 0) {
      semDose++;
      continue;
    }
    const r = ligador.doNome(a.nome_comercial, a.unidade_medida, quantidade);
    const { linha } = linhaDe(a.produtor_id, null, r.produto, r.unidade);
    if (r.estado === "ligado" && linha.ligacao === "a_ligar" && !linha.movimentos.length)
      linha.ligacao = "ligado";
    const daSafra = !filtro.safra || a.safra_id === filtro.safra;
    if (usada) {
      linha.usado += r.quantidade;
      if (daSafra) linha.usado_safra += r.quantidade;
    } else {
      linha.comprometido += r.quantidade;
      if (daSafra) linha.comprometido_safra += r.quantidade;
    }
    const chave = `${nomeLimpo(r.produto)}|${r.unidade}`;
    const t = totalUsado.get(chave) ?? { nome: r.produto, unidade: r.unidade, quantidade: 0 };
    t.quantidade += r.quantidade;
    totalUsado.set(chave, t);
  }

  const unidadesDoProduto = new Map<string, Set<string>>();
  for (const { linha: l } of grupos.values()) {
    const k = `${l.produtor_id ?? l.matricula ?? ""}|${nomeLimpo(l.produto)}`;
    unidadesDoProduto.set(k, (unidadesDoProduto.get(k) ?? new Set()).add(l.unidade));
  }
  const agricola = [...grupos.values()]
    .map((g) => {
      const l = g.linha;
      const temNota = l.movimentos.length > 0;
      // devolveu tudo: vale o custo do que tinha entrado
      const [q, v] =
        l.comprado > FOLGA
          ? [l.comprado, l.comprado_valor - l.valor_sem_quantidade]
          : [g.entrouQtd, g.entrouValor];
      const custo = temNota && q > 0 ? v / q : null;
      const emReais = (x: number) => (custo === null ? null : arred(x * custo, 2));
      const saldo = l.comprado - l.usado;
      return {
        ...l,
        comprado: arred(l.comprado),
        devolvido: arred(l.devolvido),
        comprado_valor: arred(l.comprado_valor, 2),
        valor_sem_quantidade: arred(l.valor_sem_quantidade, 2),
        // sem arredondar: a tela multiplica por ele, e usado + saldo tem de fechar com o comprado
        custo_medio: custo,
        usado: arred(l.usado),
        usado_valor: emReais(l.usado),
        comprometido: arred(l.comprometido),
        comprometido_valor: emReais(l.comprometido),
        usado_safra: arred(l.usado_safra),
        comprometido_safra: arred(l.comprometido_safra),
        saldo: arred(saldo),
        saldo_valor: emReais(saldo),
        situacao: !temNota
          ? ("sem_nota" as const)
          : l.movimentos.some((m) => m.quantidade === 0 && m.valor !== 0)
            ? ("sem_quantidade" as const)
            : saldo < -FOLGA
              ? ("falta_nota" as const)
              : saldo > FOLGA
                ? ("tem_saldo" as const)
                : ("zerado" as const),
        outra_unidade:
          (unidadesDoProduto.get(`${l.produtor_id ?? l.matricula ?? ""}|${nomeLimpo(l.produto)}`)
            ?.size ?? 1) > 1,
        movimentos: l.movimentos.sort((x, y) => (y.data ?? "").localeCompare(x.data ?? "")),
      };
    })
    .filter((l) => !filtro.safra || l.usado_safra > 0 || l.comprometido_safra > 0)
    .sort(
      (a, b) =>
        porNome(a.produto, b.produto) ||
        // sem produtor por último
        Number(!a.produtor_id) - Number(!b.produtor_id) ||
        (a.produtor_id ?? a.matricula ?? "").localeCompare(b.produtor_id ?? b.matricula ?? ""),
    );

  // ---------- faturado para entrega futura, menos o entregue ----------
  const faltaEntregar = calcularFaltaEntregar(
    compras.filter((c) => passa(c.produtorId)),
    ligador,
  );

  // ---------- loja ----------
  const loja: ItemLoja[] = [
    ...compras.flatMap((c): ItemLoja[] => {
      if (!passa(c.produtorId)) return [];
      if (c.destino !== "loja" && c.destino !== "combustivel" && c.destino !== "brinde") return [];
      return [
        {
          id: c.p.id,
          origem: "capal",
          produtor_id: c.produtorId,
          matricula: c.produtorId ? null : txt(c.p.matricula),
          mes: (c.p.data_referencia ?? "").slice(0, 7),
          data: c.p.data_referencia,
          numero: c.p.numero,
          descricao: c.descricao,
          quantidade: c.quantidade,
          unidade: txt(c.p.unidade),
          valor: arred(c.sinal * c.valor, 2),
          devolucao: c.sinal < 0,
          tipo: c.destino,
          categoria: c.destino === "loja" ? categoriaDoGrupo(c.grupo) : null,
          fornecedor: "CAPAL",
        },
      ];
    }),
    ...e.notas
      .filter((m) => m.destino === "loja" && passa(m.produtor_id))
      .map((m): ItemLoja => ({
        id: m.id,
        origem: "manual",
        produtor_id: m.produtor_id,
        matricula: null,
        mes: m.data.slice(0, 7),
        data: m.data,
        numero: m.numero,
        descricao: m.produto,
        quantidade: n(m.quantidade),
        unidade: m.unidade,
        valor: n(m.valor),
        devolucao: false,
        tipo: "loja",
        categoria: m.categoria ?? "outros",
        fornecedor: m.fornecedor,
      })),
  ].sort((a, b) => (b.data ?? "").localeCompare(a.data ?? ""));

  // ---------- fila "a ligar": vale para todos os produtores, sem filtro ----------
  const produtosUsados = precosDaAplicacao(comNome, ligador);
  const itens = itensParaLigar(compras, ligador, e.ligacoes, produtosUsados);
  const comprados = new Set<string>();
  const produtosComprados = new Map<string, ProdutoRef>();
  for (const i of itens) {
    const nome = i.produto ?? nomeLimpo(i.descricao);
    const unidade = i.unidade_estoque;
    comprados.add(`${nomeLimpo(nome)}|${unidade}`);
    const preco = i.preco_medio === null ? null : i.preco_medio / i.fator;
    produtosComprados.set(`${nomeLimpo(nome)}|${unidade}`, { produto: nome, unidade, preco });
  }
  for (const m of e.notas) {
    if (m.destino !== "agricola") continue;
    const r = ligador.doNome(m.produto, m.unidade, 0);
    comprados.add(`${nomeLimpo(r.produto)}|${r.unidade}`);
  }
  const usadosSemNota = [...totalUsado.entries()]
    .filter(([chave]) => !comprados.has(chave))
    .map(([, u]) => ({
      nome: u.nome,
      unidade: u.unidade,
      quantidade: arred(u.quantidade, 2),
      candidatos: sugerir(
        {
          produto: u.nome,
          unidade: u.unidade,
          preco:
            produtosUsados.find((p) => p.produto === u.nome && p.unidade === u.unidade)?.preco ??
            null,
        },
        [...produtosComprados.values()],
      ),
    }))
    .sort((a, b) => porNome(a.nome, b.nome));

  // ---------- avisos ----------
  const numerosCapal: PainelCompras["numeros_capal"] = {};
  for (const c of compras) {
    const num = numeroDaNota(c.p.numero);
    if (num) numerosCapal[num] ??= { produtor_id: c.produtorId, data: c.p.data_referencia };
  }
  const itensFora = new Map<string, number>();
  if (passa(null))
    for (const c of lidas.filter(fora)) {
      const matricula = txt(c.p.matricula);
      itensFora.set(matricula, (itensFora.get(matricula) ?? 0) + 1);
    }
  const primeira = new Map<string, Avisos["primeira_compra"][number]>();
  const semProdutor = new Set<string>();
  for (const c of compras) {
    const matricula = txt(c.p.matricula);
    if (!c.produtorId) semProdutor.add(matricula);
    if (!passa(c.produtorId) || !c.p.data_referencia) continue;
    const atual = primeira.get(matricula);
    if (!atual || c.p.data_referencia < atual.data)
      primeira.set(matricula, {
        produtor_id: c.produtorId,
        matricula,
        data: c.p.data_referencia,
      });
  }
  const controle: PainelCompras["controle"] = {
    total: compras.length,
    agricola: 0,
    loja: 0,
    combustivel: 0,
    brinde: 0,
    faturada: 0,
    desconhecida: 0,
  };
  for (const c of compras) controle[c.destino]++;

  const doProdutor = new Set(aplicacoes.map((a) => a.safra_id));
  const semDono = new Set(
    e.aplicacoes
      .filter((a) => !a.produtor_id && foiUsada(a.status) && n(a.dose_ha) * n(a.area_ha) > 0)
      .map((a) => a.safra_id),
  );

  const notas = e.notas
    .filter((m) => passa(m.produtor_id))
    .sort((a, b) => b.data.localeCompare(a.data));

  const produtos = new Map<string, ProdutoRef>();
  for (const p of [...produtosUsados, ...produtosComprados.values()]) {
    const k = `${nomeLimpo(p.produto)}|${p.unidade}`;
    if (!produtos.has(k)) produtos.set(k, p);
  }

  return {
    migracao_pendente: e.migracaoPendente,
    filtro,
    produtores: [...e.produtores],
    safras: e.safras.filter((s) => doProdutor.has(s.id)),
    agricola,
    falta_entregar: faltaEntregar,
    loja,
    notas,
    a_ligar: itens.filter((i) => i.estado === "a_ligar"),
    ligados: itens.filter((i) => i.estado !== "a_ligar"),
    usados_sem_nota: usadosSemNota,
    nomes_ligados: e.ligacoes.filter((l) => l.fonte === "nome"),
    produtos: [...produtos.values()].sort((a, b) => porNome(a.produto, b.produto)),
    numeros_capal: numerosCapal,
    avisos: {
      natureza_desconhecida: compras
        .filter((c) => c.destino === "desconhecida" && passa(c.produtorId))
        .map((c) => ({
          natureza: c.natureza || "(vazia)",
          numero: c.p.numero,
          data: c.p.data_referencia,
          descricao: c.descricao,
          valor: c.valor,
        })),
      aplicacoes_sem_produto: aplicacoes.filter(
        (a) => passa(a.produtor_id) && !temNome(a.nome_comercial),
      ).length,
      aplicacoes_sem_dose: semDose,
      planejadas_vencidas: vencidas,
      matriculas_sem_produtor: [...semProdutor].sort(),
      safras_sem_produtor: e.safras.filter((s) => semDono.has(s.id)).map((s) => s.codigo),
      matriculas_fora: [...itensFora]
        .map(([matricula, itens]) => ({ matricula, itens }))
        .sort((a, b) => a.matricula.localeCompare(b.matricula)),
      primeira_compra: [...primeira.values()].sort((a, b) => a.data.localeCompare(b.data)),
      notas_repetidas: notas
        .filter((m) => {
          const num = numeroDaNota(m.numero);
          return num !== null && num in numerosCapal;
        })
        .map((m) => m.id),
    },
    controle,
  };
}

/** Por matrícula e produto, na unidade do estoque. A entrega soma no estoque por outro caminho. */
function calcularFaltaEntregar(compras: readonly CompraLida[], ligador: Ligador): FaltaEntregar[] {
  const m = new Map<string, FaltaEntregar>();
  const semQuantidade = new Set<string>();
  for (const c of compras) {
    const efeito = NATUREZAS[c.natureza]?.efeito;
    if (efeito !== "faturamento_futuro" && efeito !== "entrega_futura") continue;
    const r = ligador.daCapal(c.codigo, c.descricao, c.p.unidade, c.quantidade);
    const matricula = txt(c.p.matricula);
    const chave = `${matricula}|${nomeLimpo(r.produto) || r.produto}|${r.unidade}`;
    const x = m.get(chave) ?? {
      chave,
      matricula,
      produtor_id: c.produtorId,
      produto: r.produto,
      unidade: r.unidade,
      faturado: 0,
      faturado_valor: 0,
      entregue: 0,
      entregue_valor: 0,
      falta: 0,
      falta_valor: 0,
      situacao: "entregue" as const,
    };
    if (efeito === "faturamento_futuro") {
      x.faturado += r.quantidade;
      x.faturado_valor += c.valor;
    } else {
      x.entregue += r.quantidade;
      x.entregue_valor += c.valor;
    }
    if (c.quantidade === 0) semQuantidade.add(chave);
    m.set(chave, x);
  }
  return [...m.values()]
    .map((x) => {
      const falta = arred(x.faturado - x.entregue);
      const valor = arred(x.faturado_valor - x.entregue_valor, 2);
      const naoFecha = falta < -FOLGA || (falta > FOLGA && valor < 0) || semQuantidade.has(x.chave);
      return {
        ...x,
        faturado: arred(x.faturado),
        faturado_valor: arred(x.faturado_valor, 2),
        entregue: arred(x.entregue),
        entregue_valor: arred(x.entregue_valor, 2),
        falta,
        falta_valor: valor,
        situacao: naoFecha
          ? ("conferir" as const)
          : falta > FOLGA
            ? ("falta" as const)
            : ("entregue" as const),
      };
    })
    .sort((a, b) => porNome(a.produto, b.produto) || a.matricula.localeCompare(b.matricula));
}

/** Produtos da aplicação com o preço médio, para comparar com o da nota. */
function precosDaAplicacao(aplicacoes: readonly AplicacaoUso[], ligador: Ligador): ProdutoRef[] {
  const m = new Map<string, { produto: string; unidade: string; soma: number; vezes: number }>();
  for (const a of aplicacoes) {
    const r = ligador.doNome(a.nome_comercial, a.unidade_medida, 1);
    const k = `${r.produto}|${r.unidade}`;
    const x = m.get(k) ?? { produto: r.produto, unidade: r.unidade, soma: 0, vezes: 0 };
    if (n(a.preco) > 0 && r.quantidade > 0) {
      x.soma += n(a.preco) / r.quantidade;
      x.vezes++;
    }
    m.set(k, x);
  }
  return [...m.values()].map((x) => ({
    produto: x.produto,
    unidade: x.unidade,
    preco: x.vezes ? arred(x.soma / x.vezes) : null,
  }));
}

/** Um item por código da CAPAL e unidade, com a ligação atual e as propostas. */
function itensParaLigar(
  compras: readonly CompraLida[],
  ligador: Ligador,
  ligacoes: readonly Ligacao[],
  usados: readonly ProdutoRef[],
): ItemALigar[] {
  const m = new Map<
    string,
    { c: CompraLida; origem: string; quantidade: number; valor: number; semQuantidade: number }
  >();
  for (const c of compras) {
    if (c.destino !== "agricola") continue;
    const origem = unidadeOrigem(c.p.unidade);
    const chave = `${c.codigo}|${origem}`;
    const x = m.get(chave) ?? { c, origem, quantidade: 0, valor: 0, semQuantidade: 0 };
    // preço médio pelo que entrou; a devolução não muda o preço
    if (c.sinal > 0) {
      x.quantidade += c.quantidade;
      x.valor += c.valor;
      if (c.quantidade === 0) x.semQuantidade += c.valor;
    }
    m.set(chave, x);
  }
  return [...m.values()]
    .map(({ c, origem, quantidade, valor, semQuantidade }) => {
      const r = ligador.daCapal(c.codigo, c.descricao, c.p.unidade, 1);
      const u = unidadeBase(c.p.unidade);
      const preco = quantidade > 0 ? (valor - semQuantidade) / quantidade : null;
      return {
        codigo: c.codigo,
        descricao: c.descricao,
        unidade: txt(c.p.unidade) || origem,
        unidade_base: u.base,
        fator_base: u.fator,
        unidade_estoque: r.unidade,
        fator: r.quantidade,
        quantidade: arred(quantidade),
        valor: arred(valor, 2),
        preco_medio: preco === null ? null : arred(preco),
        estado: r.estado,
        produto: r.estado === "a_ligar" ? null : r.produto,
        ligacao_id:
          ligacoes.find(
            (l) => l.fonte === "capal" && l.chave === c.codigo && l.unidade_origem === origem,
          )?.id ?? null,
        candidatos:
          r.estado === "ligado"
            ? []
            : sugerir(
                {
                  produto: c.descricao,
                  unidade: u.base,
                  preco: preco === null ? null : preco / u.fator,
                },
                usados,
              ),
      };
    })
    .sort(
      (a, b) =>
        Number(b.candidatos.length > 0) - Number(a.candidatos.length > 0) || b.valor - a.valor,
    );
}

// ---------- resumos usados pela tela ----------

export interface ResumoAgricola {
  comprado: number;
  usado: number;
  saldo: number;
  falta_nota: number;
  sem_nota: number;
  /** R$ de nota com quantidade 0: está no comprado, fora do usado e do saldo. */
  sem_quantidade: number;
}

/** Saldo negativo não abate o positivo: fica contado como "falta nota". */
export function resumoAgricola(linhas: readonly LinhaAgricola[]): ResumoAgricola {
  const soma = (f: (l: LinhaAgricola) => number) =>
    arred(
      linhas.reduce((t, l) => t + f(l), 0),
      2,
    );
  return {
    comprado: soma((l) => l.comprado_valor),
    usado: soma((l) => l.usado_valor ?? 0),
    saldo: soma((l) => Math.max(0, l.saldo_valor ?? 0)),
    falta_nota: linhas.filter((l) => l.situacao === "falta_nota").length,
    sem_nota: linhas.filter((l) => l.situacao === "sem_nota" && l.usado > 0).length,
    sem_quantidade: soma((l) => l.valor_sem_quantidade),
  };
}

export interface ResumoLoja {
  meses: string[];
  /** Categoria × mês, só as que têm gasto; `total` da categoria no período. */
  categorias: {
    id: CategoriaLoja;
    rotulo: string;
    criacao: boolean;
    por_mes: Record<string, number>;
    total: number;
  }[];
  total_mes: Record<string, number>;
  total: number;
  criacao: number;
  /** À parte: não entram no total da loja nem na Frota. */
  combustivel: number;
  brinde: number;
}

export function resumoLoja(itens: readonly ItemLoja[]): ResumoLoja {
  const daLoja = itens.filter((i) => i.tipo === "loja");
  const soma = (xs: readonly ItemLoja[]) =>
    arred(
      xs.reduce((t, i) => t + i.valor, 0),
      2,
    );
  const meses = [...new Set(daLoja.map((i) => i.mes))].sort().reverse();
  const porMes = (xs: readonly ItemLoja[]) =>
    Object.fromEntries(meses.map((m) => [m, soma(xs.filter((i) => i.mes === m))]));
  const categorias = CATEGORIAS_LOJA.flatMap((c) => {
    const xs = daLoja.filter((i) => i.categoria === c.id);
    return xs.length
      ? [
          {
            id: c.id,
            rotulo: c.rotulo,
            criacao: c.criacao,
            por_mes: porMes(xs),
            total: soma(xs),
          },
        ]
      : [];
  });
  return {
    meses,
    categorias,
    total_mes: porMes(daLoja),
    total: soma(daLoja),
    criacao: arred(
      categorias.filter((c) => c.criacao).reduce((t, c) => t + c.total, 0),
      2,
    ),
    combustivel: soma(itens.filter((i) => i.tipo === "combustivel")),
    brinde: soma(itens.filter((i) => i.tipo === "brinde")),
  };
}
