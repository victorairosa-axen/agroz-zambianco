/** Quem pode mudar o quê num perfil (regras puras, testáveis). */

export const PAPEIS = ["admin", "gestor", "operador"] as const;
export type PapelPerfil = (typeof PAPEIS)[number];

export const papelValido = (v: unknown): v is PapelPerfil =>
  typeof v === "string" && (PAPEIS as readonly string[]).includes(v);

export interface MudancaPerfil {
  nome?: string;
  papel?: PapelPerfil;
  ativo?: boolean;
}

/** Resultado: os campos que podem ir para o banco, ou o erro (status e mensagem). */
export type ResultadoMudanca =
  { ok: true; campos: MudancaPerfil } | { ok: false; status: 400 | 403; detalhe: string };

/**
 * Filtra o PATCH de um perfil.
 * - admin: nome, papel e ativo de qualquer perfil;
 * - demais: só o próprio nome (o papel pode vir no corpo se for o mesmo de hoje,
 *   como a tela manda); nunca ativo.
 * Qualquer outra coluna (email, id, datas) é recusada.
 */
export function mudancaPermitida(
  quem: { id: string; papel: string },
  alvoId: string,
  dados: Record<string, unknown>,
): ResultadoMudanca {
  const estranhos = Object.keys(dados).filter((k) => !["nome", "papel", "ativo"].includes(k));
  if (estranhos.length)
    return {
      ok: false,
      status: 400,
      detalhe: `Campo não pode ser alterado: ${estranhos.join(", ")}`,
    };
  const campos: MudancaPerfil = {};
  if (dados["nome"] !== undefined) {
    const nome = typeof dados["nome"] === "string" ? dados["nome"].trim() : "";
    if (!nome || nome.length > 120) return { ok: false, status: 400, detalhe: "Nome inválido" };
    campos.nome = nome;
  }
  if (dados["papel"] !== undefined) {
    if (!papelValido(dados["papel"])) return { ok: false, status: 400, detalhe: "Papel inválido" };
    campos.papel = dados["papel"];
  }
  if (dados["ativo"] !== undefined) {
    if (typeof dados["ativo"] !== "boolean")
      return { ok: false, status: 400, detalhe: "ativo deve ser verdadeiro ou falso" };
    campos.ativo = dados["ativo"];
  }
  if (quem.papel === "admin") return { ok: true, campos };

  const negado = { ok: false, status: 403, detalhe: "Ação permitida só para: admin" } as const;
  if (quem.id !== alvoId || campos.ativo !== undefined) return negado;
  if (campos.papel !== undefined && campos.papel !== quem.papel) return negado;
  delete campos.papel;
  return { ok: true, campos };
}

/** A mudança tira o alvo (hoje admin ativo) do papel de admin ativo? */
export const tiraAdmin = (alvo: { papel: string; ativo: boolean }, campos: MudancaPerfil) =>
  alvo.papel === "admin" &&
  alvo.ativo &&
  ((campos.papel !== undefined && campos.papel !== "admin") || campos.ativo === false);
