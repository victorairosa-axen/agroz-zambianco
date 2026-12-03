/** Sincronização CAPAL no servidor: token do coletor, contas para o coletor e
 *  gravação do lote (extrato, títulos com baixa, posições, documentos brutos).
 *
 *  As regras puras estão em `@/lib/capal/lote` (testadas). Aqui só o banco.
 *  Tudo é idempotente: reenviar o mesmo lote não duplica nada. */

import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError, getSupabaseAdmin } from "@/lib/db.server";
import { segredosBatem } from "@/lib/auth/regras";
import { aplicarRegras, type LinhaExtrato } from "@/lib/fluxo.server";
import {
  TIPOS_POSICAO,
  bloqueioDaBaixaPorAusencia,
  coincidenciasComPlanilha,
  compararTitulos,
  contaIdDaMatricula,
  contagemDeRecusas,
  divergenciasExtrato,
  linhasExtrato,
  linhasPosicoes,
  linhasTitulos,
  novoContadorPosicoes,
  problemasDoLote,
  statusFinal,
  substituicaoDaPlanilha,
  titulosBaixadosPorAusencia,
  titulosConferemComSaldos,
  type ContadorPosicoes,
  type ExtratoGravado,
  type LinhaPosicaoCapal,
  type LoteCapal,
  type TipoPosicao,
  type TituloDePlanilha,
  type TituloGravado,
} from "@/lib/capal/lote";
import { MATRICULA_VALIDA, idDaChave, validarConta, type EntradaConta } from "@/lib/capal/contas";

const env = () =>
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

/** Token compartilhado com o coletor. Sem ele, as rotas do coletor ficam fechadas. */
export function tokenColetor(): string {
  const token = env()["CAPAL_SYNC_TOKEN"];
  if (!token) {
    throw new ApiError(
      503,
      "Coleta CAPAL desativada: configure o secret CAPAL_SYNC_TOKEN no servidor e no coletor",
    );
  }
  return token;
}

export function exigirTokenColetor(request: Request): void {
  const esperado = tokenColetor();
  const recebido =
    request.headers.get("x-capal-token") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";
  if (!segredosBatem(recebido, esperado))
    throw new ApiError(401, "Token de sincronização inválido");
}

/** Chave pública que o navegador usa para cifrar a senha (SPKI em base64). */
export function chavePublicaCapal(): string | null {
  const bruto = (env()["CAPAL_CHAVE_PUBLICA"] ?? "")
    .replace(/-----[^-]+-----/g, "")
    .replace(/\s+/g, "");
  return bruto || null;
}

/** Cliente de serviço: a senha cifrada e as tabelas da coleta só abrem para a service role. */
export function clienteServicoCapal(): SupabaseClient {
  try {
    return getSupabaseAdmin();
  } catch (e) {
    if (e instanceof ApiError && e.status === 503)
      throw new ApiError(
        503,
        "Coleta CAPAL requer a service role no servidor: configure o secret SERVICE_ROLE_KEY",
      );
    throw e;
  }
}

function erroDb(contexto: string, error: { message: string } | null): void {
  if (error) throw new ApiError(500, `${contexto}: ${error.message}`);
}

// ---------- rotas do coletor ----------

export async function contasParaColetor(sb: SupabaseClient) {
  const { data, error } = await sb
    .from("capal_contas")
    .select("matricula, usuario, ativa, senha_cifrada, teste_solicitado_em, pausada_por_login_em")
    .not("senha_cifrada", "is", null)
    .order("matricula");
  erroDb("Contas CAPAL", error);
  // a rotina começa a janela na última coleta boa (PC desligado ou envio falho)
  const { data: status, error: eStatus } = await sb
    .from("vw_capal_status")
    .select("matricula, ultima_boa_em");
  erroDb("Situação das contas CAPAL", eStatus);
  const boa = new Map((status ?? []).map((s) => [s.matricula as string, s.ultima_boa_em]));
  return {
    contas: (data ?? []).map((c) => ({
      ...c,
      ultima_boa_em: boa.get(c.matricula as string) ?? null,
    })),
  };
}

export async function registrarTeste(
  sb: SupabaseClient,
  entrada: { matricula?: unknown; ok?: unknown; erro?: unknown },
) {
  const matricula = String(entrada.matricula ?? "");
  if (!/^[0-9]{1,10}$/.test(matricula)) throw new ApiError(422, "Matrícula inválida");
  const ok = entrada.ok === true;
  const { data, error } = await sb
    .from("capal_contas")
    .update({
      ultimo_teste_em: new Date().toISOString(),
      ultimo_teste_ok: ok,
      ultimo_teste_erro: ok ? null : String(entrada.erro ?? "falhou").slice(0, 500),
      teste_solicitado_em: null,
      // acesso conferido: a coleta volta a tentar a conta
      ...(ok ? { recusas_login: 0, pausada_por_login_em: null } : {}),
    })
    .eq("matricula", matricula)
    .select("matricula");
  erroDb("Resultado do teste", error);
  if (!data?.length) throw new ApiError(404, "Matrícula não cadastrada em Ajustes › Contas CAPAL");
  return { matricula, ok };
}

// ---------- gravação do lote ----------

async function sha256(texto: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Conta do extrato da matrícula (contas_bancarias), criada na primeira coleta. */
async function garantirConta(
  sb: SupabaseClient,
  matricula: string,
  atual: string | null,
): Promise<string> {
  if (atual) return atual;
  const id = contaIdDaMatricula(matricula);
  const { error } = await sb
    .from("contas_bancarias")
    .upsert(
      { id, nome: `CAPAL ${matricula}`, apelido: "CAPAL" },
      { onConflict: "id", ignoreDuplicates: true },
    );
  erroDb("Conta da matrícula", error);
  erroDb(
    "Ligação da conta",
    (await sb.from("capal_contas").update({ conta_id: id }).eq("matricula", matricula)).error,
  );
  return id;
}

interface Resumo {
  novos: Record<string, number>;
  atualizados: Record<string, number>;
  repetidos: Record<string, number>;
  avisos: string[];
  erros: string[];
}

async function gravarExtrato(
  sb: SupabaseClient,
  lote: LoteCapal,
  contaId: string,
  importacaoId: string,
  r: Resumo,
) {
  if (!lote.extrato) return;
  if (lote.extrato.saldo_confere === false) {
    r.erros.push("extrato não gravado: o saldo informado não fecha com os lançamentos");
    return;
  }
  const linhas = linhasExtrato(lote, contaId);
  const gravados: ExtratoGravado[] = [];
  for (let i = 0; i < linhas.length; i += 200) {
    const { data, error } = await sb
      .from("extrato_lancamentos")
      .select("ref_externa, data, tipo, valor")
      .in(
        "ref_externa",
        linhas.slice(i, i + 200).map((l) => l.ref_externa),
      );
    erroDb("Extrato existente", error);
    gravados.push(...((data ?? []) as ExtratoGravado[]));
  }
  const existentes = new Set(gravados.map((g) => g.ref_externa));
  // mesma referência com outra data, tipo ou valor: a CAPAL pode ter renumerado a
  // sequência; nada é sobrescrito e a coleta fica parcial para conferir
  const divergentes = divergenciasExtrato(linhas, gravados);
  if (divergentes.length)
    r.erros.push(
      `extrato: ${divergentes.length} lançamento(s) já gravado(s) chegaram diferentes da CAPAL (sequência renumerada?), não sobrescritos: ${divergentes.slice(0, 5).join(", ")}`,
    );
  const novas = linhas.filter((l) => !existentes.has(l.ref_externa));
  if (novas.length) {
    const { data: regras, error } = await sb
      .from("regras_classificacao")
      .select("contem,categoria")
      .order("prioridade");
    erroDb("Regras de classificação", error);
    aplicarRegras(
      novas as unknown as LinhaExtrato[],
      (regras ?? []) as { contem: string; categoria: string }[],
    );
  }
  for (let i = 0; i < novas.length; i += 500) {
    const parte = novas.slice(i, i + 500).map((l) => ({ ...l, importacao_id: importacaoId }));
    erroDb("Gravação do extrato", (await sb.from("extrato_lancamentos").insert(parte)).error);
  }
  r.novos["lançamentos"] = novas.length;
  r.repetidos["lançamentos"] = linhas.length - novas.length;
}

async function gravarTitulos(sb: SupabaseClient, lote: LoteCapal, importacaoId: string, r: Resumo) {
  const bloco = lote.titulos_pagar;
  if (!bloco) return;
  if (bloco.total_confere === false) {
    r.erros.push("títulos não gravados: o total informado não fecha com a lista");
    return;
  }
  const linhas = linhasTitulos(lote);
  const { data: gravados, error } = await sb
    .from("titulos_financeiros")
    .select("chave, valor_pago, valor_pendente, situacao, data_vencimento, valor_titulo")
    .eq("tipo", "pagar")
    .like("chave", `capal|${lote.matricula}|%`);
  erroDb("Títulos existentes", error);
  const atuais = (gravados ?? []) as (TituloGravado & { valor_titulo: number })[];
  const { inserir, atualizar, iguais } = compararTitulos(linhas, atuais);
  const gravar = [...inserir, ...atualizar].map((t) => ({ ...t, importacao_id: importacaoId }));
  for (let i = 0; i < gravar.length; i += 500)
    erroDb(
      "Gravação dos títulos",
      (
        await sb
          .from("titulos_financeiros")
          .upsert(gravar.slice(i, i + 500), { onConflict: "tipo,chave" })
      ).error,
    );

  // títulos que já vieram por planilha: a CAPAL substitui (decisão D2 do Victor);
  // o da planilha vira "cancelado" com a marca, sem apagar
  const { data: dePlanilha, error: ePlanilha } = await sb
    .from("titulos_financeiros")
    .select(
      "id, documento, data_vencimento, valor_titulo, matricula_origem, situacao, status_original",
    )
    .eq("tipo", "pagar")
    .eq("matricula_origem", lote.matricula)
    .neq("situacao", "cancelado")
    .not("chave", "like", "capal|%");
  erroDb("Títulos de planilha", ePlanilha);
  const planilha = (dePlanilha ?? []) as TituloDePlanilha[];
  const porId = new Map(planilha.map((p) => [p.id, p]));
  let substituidos = 0;
  for (const par of coincidenciasComPlanilha(linhas, planilha)) {
    const { error: e } = await sb
      .from("titulos_financeiros")
      .update(substituicaoDaPlanilha(porId.get(par.planilha_id)!, par.chave, lote.periodo.fim))
      .eq("id", par.planilha_id)
      .neq("situacao", "cancelado");
    erroDb("Substituição de título de planilha", e);
    substituidos++;
  }

  // baixa por ausência só com resposta completa e conferida (achado 7 do ZamRev)
  let baixados = 0;
  const sumiram = titulosBaixadosPorAusencia(atuais, linhas, {
    inicio: bloco.inicio,
    fim: bloco.fim,
  });
  const abertosNaJanela = titulosBaixadosPorAusencia(atuais, [], {
    inicio: bloco.inicio,
    fim: bloco.fim,
  }).length;
  const bloqueio = bloqueioDaBaixaPorAusencia(lote, abertosNaJanela, sumiram.length);
  if (bloqueio && sumiram.length)
    r.erros.push(
      `baixa por ausência suspensa (${sumiram.length} título(s) saíram da lista): ${bloqueio}`,
    );
  if (!bloqueio) {
    const valorDe = new Map(atuais.map((a) => [a.chave, Number(a.valor_titulo ?? 0)]));
    const hoje = lote.periodo.fim;
    for (const chave of sumiram) {
      const { error: e } = await sb
        .from("titulos_financeiros")
        .update({
          situacao: "quitado",
          valor_pago: valorDe.get(chave) ?? 0,
          valor_pendente: 0,
          status_original: `CAPAL: baixado (saiu da lista em ${hoje})`,
          importacao_id: importacaoId,
        })
        .eq("tipo", "pagar")
        .eq("chave", chave);
      erroDb("Baixa de título", e);
      baixados++;
    }
  }
  r.novos["títulos"] = inserir.length;
  r.atualizados["títulos"] = atualizar.length;
  r.atualizados["títulos baixados"] = baixados;
  r.repetidos["títulos"] = iguais;
  if (substituidos) r.atualizados["títulos de planilha substituídos pela CAPAL"] = substituidos;
}

async function gravarDocumentosEPosicoes(
  sb: SupabaseClient,
  lote: LoteCapal,
  coletaId: string | null,
  r: Resumo,
) {
  const docs = lote.documentos.map((d) => ({
    coleta_id: coletaId,
    matricula: lote.matricula,
    tipo: d.tipo,
    periodo_inicio: d.inicio,
    periodo_fim: d.fim,
    content_type: d.content_type || "application/octet-stream",
    origem: d.origem ?? null,
    hash: d.hash,
    tamanho: d.tamanho ?? 0,
    conteudo_json: d.conteudo_json ?? null,
    conteudo_base64: d.conteudo_json == null ? (d.conteudo_base64 ?? null) : null,
  }));
  const ids = new Map<string, string>();
  if (docs.length) {
    const { data, error } = await sb
      .from("capal_documentos")
      .upsert(docs, { onConflict: "matricula,tipo,periodo_inicio,periodo_fim,hash" })
      .select("id, tipo, hash");
    erroDb("Documentos brutos", error);
    for (const d of data ?? []) ids.set(`${d.tipo}|${d.hash}`, d.id as string);
  }
  r.novos["documentos"] = docs.length;

  const posicoes: (LinhaPosicaoCapal & {
    documento_id: string | null;
    coleta_id: string | null;
  })[] = [];
  // um contador por tipo: as páginas de compras não repetem chave no mesmo upsert
  const contadores = new Map<string, ContadorPosicoes>();
  for (const d of lote.documentos) {
    if (!TIPOS_POSICAO.includes(d.tipo as TipoPosicao) || d.conteudo_json == null) continue;
    if (lote.coleta.erros_por_tipo?.[d.tipo]) continue;
    const contador = contadores.get(d.tipo) ?? novoContadorPosicoes();
    contadores.set(d.tipo, contador);
    for (const p of linhasPosicoes(
      lote.matricula,
      d.tipo as TipoPosicao,
      d.conteudo_json,
      lote.periodo.fim,
      contador,
    ))
      posicoes.push({
        ...p,
        documento_id: ids.get(`${d.tipo}|${d.hash}`) ?? null,
        coleta_id: coletaId,
      });
  }
  for (let i = 0; i < posicoes.length; i += 500)
    erroDb(
      "Posições",
      (
        await sb.from("capal_posicoes").upsert(posicoes.slice(i, i + 500), {
          onConflict: "matricula,tipo,data_referencia,chave",
        })
      ).error,
    );
  const semData = contadores.get("romaneios")?.descartados ?? 0;
  if (semData)
    r.erros.push(
      `romaneios: ${semData} sem data reconhecida não foram gravados (formato da consulta a confirmar)`,
    );
  r.novos["posições"] = posicoes.length;
}

/** Grava um lote do coletor. Cada parte que falha vira erro da coleta (parcial),
 *  sem desfazer as outras partes já gravadas. */
export async function sincronizarCapal(sb: SupabaseClient, entrada: unknown) {
  const problemas = problemasDoLote(entrada);
  if (problemas.length) throw new ApiError(422, `Lote inválido: ${problemas.join("; ")}`);
  const lote = entrada as LoteCapal;

  const { data: conta, error: eConta } = await sb
    .from("capal_contas")
    .select("matricula, conta_id, recusas_login")
    .eq("matricula", lote.matricula)
    .maybeSingle();
  erroDb("Conta CAPAL", eConta);
  if (!conta)
    throw new ApiError(422, `Matrícula ${lote.matricula} não cadastrada em Ajustes › Contas CAPAL`);

  const { data: coleta, error: eColeta } = await sb
    .from("capal_coletas")
    .insert({
      matricula: lote.matricula,
      status: "em_andamento",
      iniciada_em: lote.coleta.iniciada_em,
      periodo_inicio: lote.periodo.inicio,
      periodo_fim: lote.periodo.fim,
      tipos: lote.coleta.tipos ?? [],
      erros_por_tipo: lote.coleta.erros_por_tipo ?? {},
      erro: lote.coleta.erro ?? null,
    })
    .select("id")
    .single();
  erroDb("Registro da coleta", eColeta);
  const coletaId = (coleta?.id as string | undefined) ?? null;

  const r: Resumo = { novos: {}, atualizados: {}, repetidos: {}, avisos: [], erros: [] };
  const tentar = async <T>(parte: string, fn: () => Promise<T>): Promise<T | null> => {
    try {
      return await fn();
    } catch (e) {
      r.erros.push(`${parte}: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  };

  await tentar("documentos e posições", () => gravarDocumentosEPosicoes(sb, lote, coletaId, r));

  let importacaoId: string | null = null;
  if (lote.extrato || lote.titulos_pagar) {
    importacaoId = await tentar("registro da importação", async (): Promise<string> => {
      const hashes = lote.documentos
        .map((d) => d.hash)
        .sort()
        .join(",");
      const chave = `capal|${lote.matricula}|${await sha256(`${lote.periodo.inicio}|${lote.periodo.fim}|${hashes}`)}`;
      const anterior = await sb
        .from("importacoes")
        .select("id")
        .eq("chave_envio", chave)
        .maybeSingle();
      erroDb("Importação anterior", anterior.error);
      if (anterior.data) return anterior.data.id as string;
      const nova = await sb
        .from("importacoes")
        .insert({
          tipo: "webhook",
          arquivo_nome: `CAPAL ${lote.matricula} ${lote.periodo.inicio} a ${lote.periodo.fim}`,
          total_registros:
            (lote.extrato?.lancamentos.length ?? 0) + (lote.titulos_pagar?.titulos.length ?? 0),
          modulo: "financeiro",
          tipo_dado: "capal",
          destino: "extrato_lancamentos, titulos_financeiros",
          matricula: lote.matricula,
          usuario: "coletor CAPAL",
          status: "processando",
          chave_envio: chave,
          detalhes: { origem: "coletor_capal", coleta_id: coletaId },
        })
        .select("id")
        .single();
      erroDb("Registro da importação", nova.error);
      return nova.data?.id as string;
    });
  }

  if (importacaoId) {
    const impId: string = importacaoId;
    const contaId = await tentar("conta da matrícula", () =>
      garantirConta(sb, lote.matricula, conta.conta_id as string | null),
    );
    if (contaId) await tentar("extrato", () => gravarExtrato(sb, lote, contaId, impId, r));
    await tentar("títulos", () => gravarTitulos(sb, lote, impId, r));
    const importados =
      (r.novos["lançamentos"] ?? 0) + (r.novos["títulos"] ?? 0) + (r.atualizados["títulos"] ?? 0);
    const duplicados = (r.repetidos["lançamentos"] ?? 0) + (r.repetidos["títulos"] ?? 0);
    await sb
      .from("importacoes")
      .update({
        importados,
        duplicados,
        erros: r.erros.length,
        status: r.erros.length ? "falhou" : "concluida",
        detalhes: { origem: "coletor_capal", coleta_id: coletaId, resumo: r },
      })
      .eq("id", impId);
  }

  // senha recusada pausa a conta; login que passou zera a contagem
  const recusas = contagemDeRecusas(Number(conta.recusas_login ?? 0), lote);
  if (recusas)
    await tentar("pausa por senha recusada", async () =>
      erroDb(
        "Pausa por senha recusada",
        (
          await sb
            .from("capal_contas")
            .update({
              recusas_login: recusas.recusas_login,
              ...(recusas.pausar ? { pausada_por_login_em: new Date().toISOString() } : {}),
            })
            .eq("matricula", lote.matricula)
        ).error,
      ),
    );
  if (recusas?.pausar)
    r.avisos.push(
      "a CAPAL recusou a senha: conta pausada até a senha ser digitada de novo em Ajustes ou o Testar acesso passar",
    );

  const status = statusFinal(lote.coleta.status, r.erros.length);
  if (coletaId) {
    await sb
      .from("capal_coletas")
      .update({
        status,
        concluida_em: lote.coleta.concluida_em,
        erro: [lote.coleta.erro, ...r.erros].filter(Boolean).join(" · ").slice(0, 2000) || null,
        resumo: {
          novos: r.novos,
          atualizados: r.atualizados,
          repetidos: r.repetidos,
          avisos: r.avisos,
          // o que o leitor conferiu perto da fonte (selos "saldo confere" e "total confere")
          conferencia: {
            extrato: lote.extrato ? lote.extrato.saldo_confere : null,
            titulos: lote.titulos_pagar ? lote.titulos_pagar.total_confere : null,
            // títulos em aberto × "a pagar" da posição de saldos (vencido + a vencer)
            titulos_x_saldos: titulosConferemComSaldos(lote),
          },
        },
        importacao_id: importacaoId,
      })
      .eq("id", coletaId);
  }

  return {
    matricula: lote.matricula,
    coleta_id: coletaId,
    status,
    novos: r.novos,
    atualizados: r.atualizados,
    repetidos: r.repetidos,
    avisos: r.avisos,
    erros: r.erros,
  };
}

// ---------- Ajustes › Contas CAPAL (usuário logado; nunca devolve a senha) ----------

/** Colunas que as telas podem ver. A senha cifrada fica de fora de propósito. */
const COLUNAS_CONTA =
  "matricula, titular, usuario, ativa, tem_senha, chave_id, conta_id, teste_solicitado_em, ultimo_teste_em, ultimo_teste_ok, ultimo_teste_erro, created_at, updated_at";

export async function chaveAtual(): Promise<{ chave: string | null; chave_id: string | null }> {
  const chave = chavePublicaCapal();
  return { chave, chave_id: chave ? await idDaChave(chave) : null };
}

function matriculaDaRota(m: string): string {
  if (!MATRICULA_VALIDA.test(m)) throw new ApiError(422, "Matrícula inválida");
  return m;
}

export async function listarContas(sb: SupabaseClient) {
  const { data, error } = await sb.from("vw_capal_status").select("*").order("matricula");
  erroDb("Contas CAPAL", error);
  const { chave_id } = await chaveAtual();
  // senha cifrada com outra chave não abre no coletor: a tela pede para digitar de novo
  return {
    chave_configurada: !!chave_id,
    contas: (data ?? []).map((c) => ({
      ...c,
      senha_chave_antiga: !!(c.tem_senha && chave_id && c.chave_id !== chave_id),
    })),
  };
}

export async function criarConta(sb: SupabaseClient, entrada: EntradaConta) {
  const { chave_id } = await chaveAtual();
  const { conta, erros } = validarConta(entrada, { nova: true, chaveIdAtual: chave_id });
  if (erros.length) throw new ApiError(422, erros.join("; "));
  const { data, error } = await sb
    .from("capal_contas")
    .insert({ ativa: true, ...conta })
    .select(COLUNAS_CONTA)
    .single();
  if (error?.code === "23505")
    throw new ApiError(409, `Matrícula ${conta.matricula} já cadastrada`);
  erroDb("Cadastro da conta", error);
  return data;
}

export async function alterarConta(sb: SupabaseClient, matricula: string, entrada: EntradaConta) {
  const { chave_id } = await chaveAtual();
  const { conta, erros } = validarConta(entrada, { nova: false, chaveIdAtual: chave_id });
  if (erros.length) throw new ApiError(422, erros.join("; "));
  if (!Object.keys(conta).length) throw new ApiError(422, "Nada para alterar");
  const { data, error } = await sb
    .from("capal_contas")
    .update(conta)
    .eq("matricula", matriculaDaRota(matricula))
    .select(COLUNAS_CONTA)
    .maybeSingle();
  erroDb("Alteração da conta", error);
  if (!data) throw new ApiError(404, "Matrícula não cadastrada");
  return data;
}

/** Remove só o acesso. Histórico de coletas, extrato e títulos continuam. */
export async function removerConta(sb: SupabaseClient, matricula: string) {
  const { data, error } = await sb
    .from("capal_contas")
    .delete()
    .eq("matricula", matriculaDaRota(matricula))
    .select("matricula");
  erroDb("Remoção da conta", error);
  if (!data?.length) throw new ApiError(404, "Matrícula não cadastrada");
  return { removida: matricula };
}

/** Marca o pedido de teste; o coletor atende com `testar-pendentes` e grava o resultado. */
export async function pedirTeste(sb: SupabaseClient, matricula: string) {
  const { data, error } = await sb
    .from("capal_contas")
    .update({ teste_solicitado_em: new Date().toISOString() })
    .eq("matricula", matriculaDaRota(matricula))
    .select(COLUNAS_CONTA)
    .maybeSingle();
  erroDb("Pedido de teste", error);
  if (!data) throw new ApiError(404, "Matrícula não cadastrada");
  if (!data.tem_senha) throw new ApiError(422, "Cadastre a senha antes de testar");
  return data;
}
