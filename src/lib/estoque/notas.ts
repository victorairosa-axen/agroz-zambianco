/** Nota lançada à mão: compra de outra unidade ou de outra empresa. */

import { nomeProduto, type Ligacao } from "./ligacoes";
import { ehCategoriaLoja, unidadeOrigem, type CategoriaLoja } from "./regras";

export interface NotaManual {
  id: string;
  produtor_id: string | null;
  fornecedor: string;
  numero: string | null;
  data: string;
  vencimento: string | null;
  produto: string;
  quantidade: number;
  unidade: string;
  valor: number;
  destino: "agricola" | "loja";
  categoria: CategoriaLoja | null;
  observacao: string | null;
}

/** Número da nota para comparar: "NF 0.021-5" e "215" são a mesma; vazio não compara. */
export function numeroDaNota(v: unknown): string | null {
  const d = String(v ?? "")
    .replace(/\D/g, "")
    .replace(/^0+/, "");
  return d || null;
}

const texto = (v: unknown): string | null => {
  const t = typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
  return t || null;
};

/** Acima disso é erro de digitação, não compra. */
const TETO = 1e9;

/** Só número de verdade ou texto de número. `Number()` aceitaria true, [5] e 1e300. */
function numero(v: unknown): number | null {
  const x =
    typeof v === "number"
      ? v
      : typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim())
        ? Number(v)
        : NaN;
  return Number.isFinite(x) && Math.abs(x) <= TETO ? x : null;
}

/** O corpo do envio como objeto; vazio, lista ou texto solto não servem. */
const campos = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

export const CORPO_VAZIO = "Os dados não chegaram. Preencha e envie de novo.";

/** "2026-02-30" e ano fora do razoável não passam. */
export function dataValida(v: unknown): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v ?? ""));
  if (!m) return null;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (ano < 2000 || ano > 2100) return null;
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia ? m[0] : null;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const ehUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** Confere o formulário. Devolve a linha pronta para gravar ou a frase do erro. */
export function validarNota(corpo: unknown): { nota: Omit<NotaManual, "id"> } | { erro: string } {
  const b = campos(corpo);
  if (!b) return { erro: CORPO_VAZIO };
  const destino = b["destino"];
  if (destino !== "agricola" && destino !== "loja") return { erro: "Escolha o destino da nota." };
  const produtor = texto(b["produtor_id"]);
  if (produtor && !ehUuid(produtor)) return { erro: "Produtor inválido." };
  if (!produtor && destino === "agricola")
    return { erro: "Escolha o produtor: o estoque agrícola é separado por produtor." };
  const fornecedor = texto(b["fornecedor"]);
  if (!fornecedor) return { erro: "Informe o fornecedor." };
  const data = dataValida(b["data"]);
  if (!data) return { erro: "Informe uma data válida." };
  const vencimento = texto(b["vencimento"]);
  if (vencimento && !dataValida(vencimento)) return { erro: "O vencimento não é uma data válida." };
  const produto = destino === "agricola" ? nomeProduto(texto(b["produto"])) : texto(b["produto"]);
  if (!produto) return { erro: "Informe o produto." };
  const quantidade = numero(b["quantidade"]);
  if (quantidade === null || quantidade <= 0)
    return { erro: "A quantidade precisa ser um número maior que zero." };
  const unidade = texto(b["unidade"])?.toUpperCase();
  if (!unidade) return { erro: "Informe a unidade." };
  const valor = numero(b["valor"]);
  if (valor === null || valor < 0) return { erro: "Informe o valor total da nota." };
  return {
    nota: {
      produtor_id: produtor,
      fornecedor,
      numero: texto(b["numero"]),
      data,
      vencimento,
      produto,
      quantidade,
      unidade,
      valor,
      destino,
      categoria:
        destino === "loja" ? (ehCategoriaLoja(b["categoria"]) ? b["categoria"] : "outros") : null,
      observacao: texto(b["observacao"]),
    },
  };
}

/** O reenvio traz os mesmos dados da nota que já está gravada? */
export function mesmaNota(a: Omit<NotaManual, "id">, b: Omit<NotaManual, "id">): boolean {
  return (
    Number(a.quantidade) === Number(b.quantidade) &&
    Number(a.valor) === Number(b.valor) &&
    a.produtor_id === b.produtor_id &&
    a.fornecedor === b.fornecedor &&
    a.numero === b.numero &&
    a.data === b.data &&
    a.vencimento === b.vencimento &&
    a.produto === b.produto &&
    a.unidade === b.unidade &&
    a.destino === b.destino &&
    a.categoria === b.categoria &&
    a.observacao === b.observacao
  );
}

/** Confere a ligação escolhida na fila. */
export function validarLigacao(
  corpo: unknown,
): { ligacao: Omit<Ligacao, "id"> } | { erro: string } {
  const b = campos(corpo);
  if (!b) return { erro: CORPO_VAZIO };
  const fonte = b["fonte"];
  if (fonte !== "capal" && fonte !== "nome") return { erro: "Origem da ligação inválida." };
  const chave = fonte === "nome" ? nomeProduto(texto(b["chave"])) : texto(b["chave"]);
  if (!chave) return { erro: "Falta o item a ligar." };
  const unidade = texto(b["unidade_origem"]);
  if (!unidade) return { erro: "Falta a unidade do item a ligar." };
  const produto = nomeProduto(texto(b["produto"]));
  if (!produto) return { erro: "Escolha o produto." };
  const unidade_base = b["unidade_base"];
  if (unidade_base !== "L" && unidade_base !== "KG")
    return { erro: "A unidade do estoque precisa ser L ou KG." };
  const fator = numero(b["fator"]);
  if (fator === null || fator <= 0)
    return { erro: "O fator de conversão precisa ser um número maior que zero." };
  return {
    ligacao: {
      fonte,
      chave,
      descricao: texto(b["descricao"]),
      unidade_origem: unidadeOrigem(unidade),
      produto,
      unidade_base,
      fator,
    },
  };
}
