/** Sincronização das NF-e capturadas na SEFAZ (somente servidor).
 *
 *  A consulta à distribuição DFe exige mTLS com o certificado A1 (.pfx) do
 *  destinatário — a chave privada não sai da máquina onde o certificado está
 *  instalado. Por isso o coletor roda lá e empurra o resultado de cada
 *  varredura para cá; este módulo recebe o lote, grava o que é novo, atualiza
 *  a manifestação do que já existia e registra a execução para a tela mostrar
 *  se a captura está em dia. */

import { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "@/lib/db.server";

export interface NotaEntrada {
  chave: string;
  nsu?: string | null;
  emitente_cnpj?: string | null;
  emitente_nome?: string | null;
  valor?: number | string | null;
  dh_emissao?: string | null;
  situacao?: string | null;
  xml_resumo?: string | null;
  ciencia_protocolo?: string | null;
  ciencia_data?: string | null;
  confirmacao_protocolo?: string | null;
  confirmacao_data?: string | null;
}

export interface LoteSincronizacao {
  certificado: string;
  ult_nsu?: string | null;
  notas?: NotaEntrada[];
  origem?: string;
}

/** Token compartilhado com o coletor. Sem ele configurado, a rota fica fechada:
 *  um endpoint de ingestão aberto aceitaria nota de qualquer origem. */
export function tokenSincronizacao(): string {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  const token = env?.["NFE_SYNC_TOKEN"];
  if (!token) {
    throw new ApiError(
      503,
      "Sincronização da SEFAZ desativada: configure o secret NFE_SYNC_TOKEN no servidor e no coletor",
    );
  }
  return token;
}

/** Compara em tempo constante — evita vazar o token por diferença de tempo. */
function tokensBatem(recebido: string, esperado: string): boolean {
  if (recebido.length !== esperado.length) return false;
  let diff = 0;
  for (let i = 0; i < recebido.length; i++) {
    diff |= recebido.charCodeAt(i) ^ esperado.charCodeAt(i);
  }
  return diff === 0;
}

export function exigirToken(request: Request): void {
  const esperado = tokenSincronizacao();
  const recebido =
    request.headers.get("x-nfe-token") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";
  if (!recebido || !tokensBatem(recebido, esperado)) {
    throw new ApiError(401, "Token de sincronização inválido");
  }
}

const CHAVE_VALIDA = /^\d{44}$/;

/** Normaliza a nota como o coletor a envia (chaves do SQLite legado inclusive). */
function normalizar(nota: NotaEntrada, certificado: string) {
  const chave = String(nota.chave ?? "").trim();
  if (!CHAVE_VALIDA.test(chave)) {
    throw new ApiError(422, `Chave de acesso inválida: ${chave || "(vazia)"}`);
  }
  const valor = nota.valor === null || nota.valor === undefined ? null : Number(nota.valor);
  return {
    chave,
    nsu: String(nota.nsu ?? "").trim() || "0",
    certificado,
    emitente_cnpj: nota.emitente_cnpj ?? null,
    emitente_nome: nota.emitente_nome ?? null,
    valor: valor !== null && Number.isFinite(valor) ? valor : null,
    dh_emissao: nota.dh_emissao ?? null,
    situacao: String(nota.situacao ?? "1"),
    xml_resumo: nota.xml_resumo ?? null,
    ciencia_protocolo: nota.ciencia_protocolo ?? null,
    ciencia_data: nota.ciencia_data ?? null,
    confirmacao_protocolo: nota.confirmacao_protocolo ?? null,
    confirmacao_data: nota.confirmacao_data ?? null,
  };
}

const LOTE = 200; // upsert em blocos: um POST do coletor pode trazer centenas

/** Grava o lote de uma varredura e devolve o resumo da execução.
 *
 *  Idempotente: reenviar o mesmo lote não duplica nota nenhuma (a chave de
 *  acesso é a chave primária) e ainda atualiza a manifestação de quem já
 *  estava gravado — é assim que a ciência dada depois aparece aqui. */
export async function sincronizarLote(client: SupabaseClient, lote: LoteSincronizacao) {
  const certificado = String(lote.certificado ?? "").trim();
  if (!certificado) throw new ApiError(422, "Informe o certificado da varredura");

  const { data: cert } = await client
    .from("nfe_certificados")
    .select("arquivo")
    .eq("arquivo", certificado)
    .maybeSingle();
  if (!cert) {
    throw new ApiError(
      422,
      `Certificado "${certificado}" não cadastrado — confira o nome na aba Certificados`,
    );
  }

  const notas = (lote.notas ?? []).map((n) => normalizar(n, certificado));

  const { data: sinc } = await client
    .from("nfe_sincronizacoes")
    .insert({
      certificado,
      origem: lote.origem ?? "coletor",
      notas_recebidas: notas.length,
      ult_nsu: lote.ult_nsu ?? null,
    })
    .select("id")
    .single();
  const sincId = sinc?.id as string | undefined;

  try {
    // quantas são inéditas: contado antes de gravar, para o painel dizer o que
    // realmente chegou de novo nesta varredura
    let novas = 0;
    for (let i = 0; i < notas.length; i += LOTE) {
      const bloco = notas.slice(i, i + LOTE);
      const { data: existentes } = await client
        .from("nfe_notas")
        .select("chave")
        .in(
          "chave",
          bloco.map((n) => n.chave),
        );
      const jaTem = new Set((existentes ?? []).map((e) => e.chave as string));
      novas += bloco.filter((n) => !jaTem.has(n.chave)).length;

      const { error } = await client.from("nfe_notas").upsert(bloco, { onConflict: "chave" });
      if (error) throw new ApiError(422, error.message);
    }

    if (lote.ult_nsu) {
      const { error } = await client
        .from("nfe_controle_nsu")
        .upsert(
          { certificado, ult_nsu: String(lote.ult_nsu), atualizado_em: new Date().toISOString() },
          { onConflict: "certificado" },
        );
      if (error) throw new ApiError(422, error.message);
    }

    if (sincId) {
      await client
        .from("nfe_sincronizacoes")
        .update({ concluida_em: new Date().toISOString(), notas_novas: novas, status: "ok" })
        .eq("id", sincId);
    }

    return {
      certificado,
      recebidas: notas.length,
      novas,
      ult_nsu: lote.ult_nsu ?? null,
      sincronizacao_id: sincId ?? null,
    };
  } catch (e) {
    // a execução com falha também fica registrada: o painel precisa mostrar
    // que a captura parou, não apenas deixar de atualizar
    if (sincId) {
      await client
        .from("nfe_sincronizacoes")
        .update({
          concluida_em: new Date().toISOString(),
          status: "erro",
          detalhe: e instanceof Error ? e.message : String(e),
        })
        .eq("id", sincId);
    }
    throw e;
  }
}
