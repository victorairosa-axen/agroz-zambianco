import type { StatusMatricula } from "@/lib/capal/situacao";

/** Linha de /api/capal/contas (vw_capal_status). Nunca traz senha. */
export interface ContaCapal extends StatusMatricula {
  titular: string | null;
  usuario: string | null;
  chave_id: string | null;
  conta_id: string | null;
  teste_solicitado_em: string | null;
  ultimo_teste_em: string | null;
  ultimo_teste_ok: boolean | null;
  ultimo_teste_erro: string | null;
  ultima_erro: string | null;
  ultima_erros_por_tipo: Record<string, string> | null;
  ultima_resumo: { novos?: Record<string, number> } | null;
  senha_chave_antiga: boolean;
}

export interface RespostaContas {
  chave_configurada: boolean;
  contas: ContaCapal[];
}

export const dataHora = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
