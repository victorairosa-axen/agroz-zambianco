/** Servidor do estoque feito com as compras da CAPAL e as notas manuais.
 *
 *  Só lê `capal_posicoes`, `capal_contas` (matrícula e situação), `producao_*` e `produtores`; grava apenas nas duas tabelas
 *  novas (`estoque_notas_manuais` e `produto_equivalencias`). As contas ficam em
 *  `estoque/compras.ts`. */

import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "@/lib/db.server";
import {
  montarCompras,
  type AplicacaoUso,
  type ContaCapalRef,
  type PainelCompras,
  type PosicaoCompra,
} from "@/lib/estoque/compras";
import type { Ligacao } from "@/lib/estoque/ligacoes";
import {
  CORPO_VAZIO,
  ehUuid,
  mesmaNota,
  validarLigacao,
  validarNota,
  type NotaManual,
} from "@/lib/estoque/notas";
import { normalizarFiltroProdutor, type Produtor } from "@/lib/producao/produtores";

const PAGINA = 1000; // teto de linhas por resposta da API REST
const BLOCO = 100; // ids por filtro `in`, para o endereço não passar do limite

const COLUNAS_NOTA =
  "id,produtor_id,fornecedor,numero,data,vencimento,produto,quantidade,unidade,valor,destino,categoria,observacao";
const COLUNAS_LIGACAO = "id,fonte,chave,descricao,unidade_origem,produto,unidade_base,fator";

interface Erro {
  message: string;
  code?: string;
}
interface Resposta {
  data: unknown;
  error: Erro | null;
}

/** A tabela ainda não existe (migration não aplicada). Qualquer outro erro é erro. */
export const tabelaAusente = (e: Erro | null): boolean =>
  e?.code === "42P01" || e?.code === "PGRST205";

const SEM_TABELA =
  "O banco ainda não tem as tabelas das notas manuais e das ligações. Falta aplicar a atualização do banco.";

function conferir(r: Resposta): unknown {
  if (tabelaAusente(r.error)) throw new ApiError(503, SEM_TABELA);
  // a única referência a outra tabela é o produtor da nota
  if (r.error?.code === "23503")
    throw new ApiError(422, "Este produtor não existe mais no cadastro. Recarregue a página.");
  if (r.error) throw new ApiError(500, r.error.message);
  return r.data;
}

/** Lê tudo, página a página. Erro no meio derruba a leitura: saldo pela metade engana. */
async function lerTudo<T>(
  pagina: (de: number, ate: number) => PromiseLike<Resposta>,
): Promise<T[]> {
  const linhas: T[] = [];
  for (;;) {
    const dados = conferir(await pagina(linhas.length, linhas.length + PAGINA - 1)) as T[];
    linhas.push(...dados);
    if (dados.length < PAGINA) return linhas;
  }
}

/** Tabela nova: enquanto a migration não for aplicada, a tela abre sem ela. */
async function lerNova<T>(
  pagina: (de: number, ate: number) => PromiseLike<Resposta>,
): Promise<T[] | null> {
  try {
    return await lerTudo<T>(pagina);
  } catch (e) {
    if (e instanceof ApiError && e.status === 503) return null;
    throw e;
  }
}

/** Dia de hoje no Brasil (o servidor roda em UTC). */
const hojeNoBrasil = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

export async function painelCompras(
  sb: SupabaseClient,
  p: URLSearchParams,
): Promise<PainelCompras> {
  const safraPedida = p.get("safra") ?? "";
  if (safraPedida && !ehUuid(safraPedida)) throw new ApiError(422, "Safra inválida");
  const filtro = { produtor: normalizarFiltroProdutor(p.get("produtor")), safra: safraPedida };

  const [posicoes, contas, produtores, glebas, notas, ligacoes] = await Promise.all([
    lerTudo<PosicaoCompra>((de, ate) =>
      sb
        .from("capal_posicoes")
        .select("id,matricula,numero,data_referencia,produto,quantidade,unidade,valor,dados")
        .eq("tipo", "compras")
        .order("id")
        .range(de, ate),
    ),
    // só a situação da conta; nunca a senha nem o titular
    lerTudo<ContaCapalRef>((de, ate) =>
      sb.from("capal_contas").select("matricula,ativa").order("matricula").range(de, ate),
    ),
    lerTudo<Produtor>((de, ate) =>
      sb
        .from("produtores")
        .select("id,nome,matricula_capal")
        .order("nome")
        .order("id")
        .range(de, ate),
    ),
    // também as sem produtor: não dão baixa, mas a tela avisa em que safras isso acontece
    lerTudo<{ id: string; producao_safra_id: string; area_ha: number; produtor_id: string | null }>(
      (de, ate) =>
        sb
          .from("producao_glebas")
          .select("id,producao_safra_id,area_ha,produtor_id")
          .order("id")
          .range(de, ate),
    ),
    lerNova<NotaManual>((de, ate) =>
      sb.from("estoque_notas_manuais").select(COLUNAS_NOTA).order("id").range(de, ate),
    ),
    lerNova<Ligacao>((de, ate) =>
      sb.from("produto_equivalencias").select(COLUNAS_LIGACAO).order("id").range(de, ate),
    ),
  ]);

  const idsSafras = [...new Set(glebas.map((g) => g.producao_safra_id))];
  const blocos: string[][] = [];
  for (let i = 0; i < glebas.length; i += BLOCO)
    blocos.push(glebas.slice(i, i + BLOCO).map((g) => g.id));
  type Linha = Omit<AplicacaoUso, "produtor_id" | "safra_id" | "area_ha"> & { gleba_id: string };
  const [safras, ...partes] = await Promise.all([
    idsSafras.length
      ? lerTudo<{ id: string; codigo: string }>((de, ate) =>
          sb
            .from("producao_safras")
            .select("id,codigo")
            .in("id", idsSafras)
            .order("codigo")
            .order("id")
            .range(de, ate),
        )
      : [],
    ...blocos.map((ids) =>
      lerTudo<Linha>((de, ate) =>
        sb
          .from("producao_aplicacoes")
          .select("gleba_id,nome_comercial,unidade_medida,dose_ha,preco,status,data_aplicacao")
          .in("gleba_id", ids)
          .order("id")
          .range(de, ate),
      ),
    ),
  ]);
  const daGleba = new Map(glebas.map((g) => [g.id, g]));
  const aplicacoes = partes.flat().map((a): AplicacaoUso => {
    const g = daGleba.get(a.gleba_id);
    return {
      produtor_id: g?.produtor_id ?? null,
      safra_id: g?.producao_safra_id ?? "",
      nome_comercial: a.nome_comercial,
      unidade_medida: a.unidade_medida,
      dose_ha: a.dose_ha,
      area_ha: g?.area_ha ?? null,
      preco: a.preco,
      status: a.status,
      data_aplicacao: a.data_aplicacao,
    };
  });

  return montarCompras(
    {
      posicoes,
      contas,
      aplicacoes,
      produtores,
      safras,
      notas: (notas ?? []).map((x) => ({
        ...x,
        quantidade: Number(x.quantidade),
        valor: Number(x.valor),
      })),
      ligacoes: (ligacoes ?? []).map((x) => ({ ...x, fator: Number(x.fator) })),
      hoje: hojeNoBrasil(),
      migracaoPendente: notas === null || ligacoes === null,
    },
    filtro,
  );
}

const NAO_ACHOU = "Registro não encontrado";

/** Lê o envio. Vazio ou quebrado é erro de preenchimento, não do servidor. */
export async function lerEnvio(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiError(422, CORPO_VAZIO);
  }
}

function notaDoCorpo(b: unknown) {
  const r = validarNota(b);
  if ("erro" in r) throw new ApiError(422, r.erro);
  return r.nota;
}

function idDaUrl(id: string): string {
  if (!ehUuid(id)) throw new ApiError(404, NAO_ACHOU);
  return id;
}

export async function criarNota(sb: SupabaseClient, b: unknown) {
  const nota = notaDoCorpo(b);
  const chave = (b as Record<string, unknown>)["chave_envio"];
  if (!ehUuid(chave)) throw new ApiError(422, "Falta a chave do envio. Recarregue a página.");
  const r = await sb
    .from("estoque_notas_manuais")
    .insert({ ...nota, chave_envio: chave })
    .select(COLUNAS_NOTA)
    .single();
  if (r.error?.code !== "23505") return conferir(r);
  // clique duplo ou envio repetido: a nota já foi gravada, devolve a mesma
  const gravada = conferir(
    await sb
      .from("estoque_notas_manuais")
      .select(COLUNAS_NOTA)
      .eq("chave_envio", chave)
      .maybeSingle(),
  ) as NotaManual | null;
  if (gravada && mesmaNota(gravada, nota)) return gravada;
  // a primeira resposta se perdeu e a pessoa corrigiu: dizer "salvo" perderia a correção
  throw new ApiError(
    409,
    "Esta nota já foi salva, com outros dados. Feche, confira a lista e edite a nota se precisar.",
  );
}

export async function editarNota(sb: SupabaseClient, id: string, b: unknown) {
  const linhas = conferir(
    await sb
      .from("estoque_notas_manuais")
      .update(notaDoCorpo(b))
      .eq("id", idDaUrl(id))
      .select(COLUNAS_NOTA),
  ) as unknown[];
  if (!linhas.length) throw new ApiError(404, NAO_ACHOU);
  return linhas[0];
}

async function apagar(sb: SupabaseClient, tabela: string, id: string) {
  const linhas = conferir(
    await sb.from(tabela).delete().eq("id", idDaUrl(id)).select("id"),
  ) as unknown[];
  // o RLS apaga zero linhas sem erro: sem conferir, a tela diria que apagou
  if (!linhas.length) throw new ApiError(404, NAO_ACHOU);
}

export const apagarNota = (sb: SupabaseClient, id: string) =>
  apagar(sb, "estoque_notas_manuais", id);

/** Uma ligação por item e unidade: ligar de novo troca a anterior. */
export async function gravarLigacao(sb: SupabaseClient, b: unknown) {
  const r = validarLigacao(b);
  if ("erro" in r) throw new ApiError(422, r.erro);
  return conferir(
    await sb
      .from("produto_equivalencias")
      .upsert(r.ligacao, { onConflict: "fonte,chave,unidade_origem" })
      .select(COLUNAS_LIGACAO)
      .single(),
  );
}

export const apagarLigacao = (sb: SupabaseClient, id: string) =>
  apagar(sb, "produto_equivalencias", id);
