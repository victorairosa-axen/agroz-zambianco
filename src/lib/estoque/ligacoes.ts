/** Ligação entre o item da nota (código da CAPAL) e o produto escrito na aplicação.
 *
 *  Só o nome igual na mesma unidade se liga sozinho (selo "sugerida"). O resto vira
 *  proposta na fila "a ligar", e quem decide é o usuário. Nada é unificado no banco:
 *  a ligação aponta o código ou o nome escrito para um produto. */

import { seConverteSozinha, unidadeBase, unidadeOrigem } from "./regras";

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Nome do produto para comparar: maiúsculas, sem acento e sem espaço sobrando. */
export const nomeProduto = (v: unknown): string =>
  semAcento(String(v ?? ""))
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();

/** Ordem alfabética de nomes; um comparador só, porque criar um por comparação é lento. */
const alfabeto = new Intl.Collator("pt-BR");
export const porNome = (a: string, b: string): number => alfabeto.compare(a, b);

/** O mesmo, sem a embalagem ("(GL5LT)", inclusive cortada no meio) nem o "SEM.SOJA". */
export const nomeLimpo = (v: unknown): string =>
  nomeProduto(v)
    .replace(/\([^)]*(\)|$)/g, " ")
    .replace(/^SEM\.\s*(SOJA|FEIJAO|MILHO|TRIGO)\s+/, "")
    .replace(/\s+/g, " ")
    .trim();

const compacto = (nome: string) => nomeLimpo(nome).replace(/[^A-Z0-9]/g, "");
const formula = (nome: string) =>
  /(\d{2})[.\- ](\d{2})[.\- ](\d{2})/.exec(nome)?.slice(1).join("-") ?? null;
const numeros = (nome: string): string[] => nomeLimpo(nome).match(/\d{3,}/g) ?? [];

/** Mesma coisa com nomes que não se parecem. Só gera proposta, nunca liga sozinho. */
const SINONIMOS: readonly (readonly [string, string])[] = [
  ["UREIA", "46-00-00"],
  ["CLORETO DE POTASSIO", "KCL"],
];

export interface Ligacao {
  id: string;
  /** 'capal' = código do item da nota; 'nome' = nome escrito na aplicação ou na nota manual. */
  fonte: "capal" | "nome";
  chave: string;
  descricao: string | null;
  /** Unidade escrita na nota ou na aplicação, já normalizada. O fator só vale nela. */
  unidade_origem: string;
  produto: string;
  unidade_base: string;
  /** Quanto 1 unidade da origem vale na unidade do estoque (ex.: 1 TN = 1000 KG). */
  fator: number;
}

export interface ProdutoRef {
  produto: string;
  unidade: string;
  /** Preço por unidade do estoque, para ajudar a conferir a proposta. */
  preco: number | null;
}

export interface Candidato extends ProdutoRef {
  motivo: string;
  /** Fator estimado; null quando só o cliente sabe (ex.: kg por mil sementes). */
  fator: number | null;
  /** Conta de apoio: preço da nota ÷ preço da aplicação. */
  fator_pelo_preco: number | null;
}

function motivoDaSemelhanca(a: string, b: string): { motivo: string; peso: number } | null {
  const ca = compacto(a);
  const cb = compacto(b);
  if (!ca || !cb) return null;
  if (ca === cb) return { motivo: "mesmo nome", peso: 4 };
  const fa = formula(a);
  if (fa && fa === formula(b)) return { motivo: "mesma fórmula", peso: 3 };
  if (Math.min(ca.length, cb.length) >= 3 && (ca.startsWith(cb) || cb.startsWith(ca)))
    return { motivo: "nome parecido", peso: 3 };
  if (quaseIguais(ca, cb)) return { motivo: "nome parecido", peso: 2 };
  const na = numeros(a);
  if (na.length && numeros(b).some((x) => na.includes(x)))
    return { motivo: "mesmo número no nome", peso: 2 };
  const [la, lb] = [nomeLimpo(a), nomeLimpo(b)];
  if (
    SINONIMOS.some(
      ([x, y]) => (la.startsWith(x) && lb.startsWith(y)) || (la.startsWith(y) && lb.startsWith(x)),
    )
  )
    return { motivo: "pode ser o mesmo adubo", peso: 1 };
  return null;
}

/** Uma letra trocada, a mais ou a menos (ESTRAVON × EXTRAVON), em nome sem número. */
function quaseIguais(a: string, b: string): boolean {
  if (/\d/.test(a + b) || Math.min(a.length, b.length) < 5) return false;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  return ra.slice(1) === rb.slice(1) || ra === rb.slice(1) || ra.slice(1) === rb;
}

/** Até três produtos que podem ser este item, do mais ao menos provável. */
export function sugerir(item: ProdutoRef, produtos: readonly ProdutoRef[]): Candidato[] {
  return produtos
    .flatMap((p) => {
      const s = motivoDaSemelhanca(item.produto, p.produto);
      if (!s) return [];
      const mesmaUnidade = p.unidade === item.unidade;
      const razao = item.preco && p.preco ? item.preco / p.preco : null;
      // com a mesma unidade, preço muito diferente derruba a proposta na ordem
      const longe = mesmaUnidade && razao !== null && Math.abs(Math.log(razao)) > Math.log(1.3);
      return [
        {
          ...p,
          motivo: s.motivo,
          fator: mesmaUnidade ? 1 : null,
          fator_pelo_preco: razao === null ? null : Math.round(razao * 1000) / 1000,
          peso: s.peso + (mesmaUnidade ? 0.5 : 0) - (longe ? 1 : 0),
          distancia: razao === null ? 9 : Math.abs(Math.log(razao)),
        },
      ];
    })
    .sort((a, b) => b.peso - a.peso || a.distancia - b.distancia || porNome(a.produto, b.produto))
    .slice(0, 3)
    .map(({ peso: _p, distancia: _d, ...c }) => c);
}

export type EstadoLigacao = "ligado" | "sugerida" | "a_ligar";

export interface Resolvido {
  produto: string;
  unidade: string;
  quantidade: number;
  estado: EstadoLigacao;
}

export class Ligador {
  /** Um item pode ter uma ligação por unidade. */
  private capal = new Map<string, Ligacao[]>();
  private nomes = new Map<string, Ligacao[]>();
  /** nome limpo → produto da aplicação e as unidades em que ele aparece */
  private usados = new Map<string, { produto: string; unidades: Set<string> }>();

  constructor(ligacoes: readonly Ligacao[], usos: readonly { nome: unknown; unidade: unknown }[]) {
    for (const l of ligacoes) {
      const mapa = l.fonte === "capal" ? this.capal : this.nomes;
      mapa.set(l.chave, [...(mapa.get(l.chave) ?? []), l]);
    }
    for (const u of usos) {
      const nome = nomeProduto(u.nome);
      if (!nome) continue;
      const { produto, unidade } = this.doNome(nome, u.unidade, 0);
      const chave = nomeLimpo(produto);
      const e = this.usados.get(chave) ?? { produto, unidades: new Set<string>() };
      e.unidades.add(unidade);
      this.usados.set(chave, e);
    }
  }

  /** A ligação feita para esta unidade. O fator dela nunca passa para outra unidade. */
  private pelaLigacao(
    ligacoes: readonly Ligacao[] | undefined,
    unidade: unknown,
    quantidade: number,
  ): Resolvido | null {
    if (!ligacoes) return null;
    const origem = unidadeOrigem(unidade);
    const exata = ligacoes.find((l) => l.unidade_origem === origem);
    if (exata)
      return {
        produto: exata.produto,
        unidade: exata.unidade_base,
        quantidade: quantidade * exata.fator,
        estado: "ligado",
      };
    // o mesmo item em outra unidade: só com a conversão certa (1 TN = 1000 KG)
    const u = unidadeBase(unidade);
    const q = quantidade * u.fator;
    const daBase = ligacoes.find((l) => l.unidade_origem === u.base);
    if (daBase)
      return {
        produto: daBase.produto,
        unidade: daBase.unidade_base,
        quantidade: q * daBase.fator,
        estado: "sugerida",
      };
    const produtos = new Set(
      ligacoes.filter((l) => l.unidade_base === u.base).map((l) => l.produto),
    );
    const [produto] = produtos;
    if (produtos.size !== 1 || !produto) return null;
    return { produto, unidade: u.base, quantidade: q, estado: "sugerida" };
  }

  /** Produto escrito à mão (aplicação ou nota manual). */
  doNome(nomeEscrito: unknown, unidade: unknown, quantidade: number): Resolvido {
    const nome = nomeProduto(nomeEscrito);
    const ligado = this.pelaLigacao(this.nomes.get(nome), unidade, quantidade);
    if (ligado) return ligado;
    const u = unidadeBase(unidade);
    return {
      produto: nome,
      unidade: u.base,
      quantidade: quantidade * u.fator,
      estado: "a_ligar",
    };
  }

  /** Item de nota da CAPAL, pelo código. */
  daCapal(codigo: string, descricao: unknown, unidade: unknown, quantidade: number): Resolvido {
    const ligado = this.pelaLigacao(this.capal.get(codigo), unidade, quantidade);
    if (ligado) {
      // um passo só: o produto escolhido pode ser uma grafia que depois foi ligada a outra
      const final = this.doNome(ligado.produto, ligado.unidade, ligado.quantidade);
      return { ...final, estado: ligado.estado };
    }
    const u = unidadeBase(unidade);
    const limpo = nomeLimpo(descricao);
    const igual = this.usados.get(limpo);
    const q = quantidade * u.fator;
    if (igual && seConverteSozinha(u.base) && igual.unidades.has(u.base))
      return { produto: igual.produto, unidade: u.base, quantidade: q, estado: "sugerida" };
    return { produto: limpo || codigo, unidade: u.base, quantidade: q, estado: "a_ligar" };
  }
}
