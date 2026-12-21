/** Nota lançada à mão: compra de outra unidade ou de outra empresa. */

import { nomeProduto } from "./ligacoes";
import { ehCategoriaLoja, type CategoriaLoja } from "./regras";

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
export function validarNota(
  b: Record<string, unknown>,
): { nota: Omit<NotaManual, "id"> } | { erro: string } {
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
  const produto = destino === "agricola" ? nomeProduto(b["produto"]) : texto(b["produto"]);
  if (!produto) return { erro: "Informe o produto." };
  const quantidade = Number(b["quantidade"]);
  if (!Number.isFinite(quantidade) || quantidade <= 0)
    return { erro: "A quantidade precisa ser maior que zero." };
  const unidade = texto(b["unidade"])?.toUpperCase();
  if (!unidade) return { erro: "Informe a unidade." };
  const valor = Number(b["valor"] === "" || b["valor"] == null ? NaN : b["valor"]);
  if (!Number.isFinite(valor) || valor < 0) return { erro: "Informe o valor total da nota." };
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

/** Confere a ligação escolhida na fila. */
export function validarLigacao(b: Record<string, unknown>):
  | {
      ligacao: {
        fonte: string;
        chave: string;
        descricao: string | null;
        produto: string;
        unidade_base: string;
        fator: number;
      };
    }
  | { erro: string } {
  const fonte = b["fonte"];
  if (fonte !== "capal" && fonte !== "nome") return { erro: "Origem da ligação inválida." };
  const chave = fonte === "nome" ? nomeProduto(b["chave"]) : texto(b["chave"]);
  if (!chave) return { erro: "Falta o item a ligar." };
  const produto = nomeProduto(b["produto"]);
  if (!produto) return { erro: "Escolha o produto." };
  const unidade_base = b["unidade_base"];
  if (unidade_base !== "L" && unidade_base !== "KG")
    return { erro: "A unidade do estoque precisa ser L ou KG." };
  const fator = Number(b["fator"]);
  if (!Number.isFinite(fator) || fator <= 0)
    return { erro: "O fator de conversão precisa ser maior que zero." };
  return {
    ligacao: { fonte, chave, descricao: texto(b["descricao"]), produto, unidade_base, fator },
  };
}
