// Zambianco Agro - Financeiro
// Edge Function: import-nota
// Importa notas fiscais (XML de NF-e ou payload JSON) e, opcionalmente,
// gera o lançamento financeiro correspondente.
//
// POST { xml?: string, nota?: {...}, arquivo_nome?: string,
//        gerar_lancamento?: boolean, conta_id?, categoria_id?, centro_custo_id? }

import { createClient } from "npm:@supabase/supabase-js@2";
import { exigirUsuarioAtivo } from "../_shared/acesso.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

interface NotaParsed {
  chave_acesso: string | null;
  numero: string | null;
  serie: string | null;
  modelo: string;
  tipo: "entrada" | "saida";
  emitente_nome: string | null;
  emitente_cnpj: string | null;
  destinatario_nome: string | null;
  destinatario_cnpj: string | null;
  valor_total: number;
  data_emissao: string | null;
  natureza_operacao: string | null;
}

function xmlTag(xml: string, tag: string): string | null {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? m[1].trim() : null;
}

// Extrai os campos principais de um XML de NF-e (nfeProc ou NFe).
export function parseNfeXml(xml: string): NotaParsed {
  const chaveMatch = xml.match(/Id\s*=\s*"NFe(\d{44})"/i) ??
    xml.match(/<chNFe>(\d{44})<\/chNFe>/i);
  const emitBlock = xmlTag(xml, "emit") ?? "";
  const destBlock = xmlTag(xml, "dest") ?? "";
  const totalBlock = xmlTag(xml, "ICMSTot") ?? xml;
  const dh = xmlTag(xml, "dhEmi") ?? xmlTag(xml, "dEmi");
  const tpNF = xmlTag(xmlTag(xml, "ide") ?? "", "tpNF"); // 0=entrada, 1=saída (na ótica do emitente)

  return {
    chave_acesso: chaveMatch ? chaveMatch[1] : null,
    numero: xmlTag(xml, "nNF"),
    serie: xmlTag(xml, "serie"),
    modelo: xmlTag(xml, "mod") === "65" ? "NFC-e" : "NF-e",
    // Para o financeiro da Zambianco: nota onde a Zambianco é destinatária = entrada (despesa)
    tipo: tpNF === "1" ? "entrada" : "saida",
    emitente_nome: xmlTag(emitBlock, "xNome"),
    emitente_cnpj: xmlTag(emitBlock, "CNPJ") ?? xmlTag(emitBlock, "CPF"),
    destinatario_nome: xmlTag(destBlock, "xNome"),
    destinatario_cnpj: xmlTag(destBlock, "CNPJ") ?? xmlTag(destBlock, "CPF"),
    valor_total: parseFloat(xmlTag(totalBlock, "vNF") ?? "0") || 0,
    data_emissao: dh ? dh.slice(0, 10) : null,
    natureza_operacao: xmlTag(xml, "natOp"),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Método não permitido" }, 405);

  // só usuário logado com perfil ativo (antes a chave pública bastava)
  const negado = await exigirUsuarioAtivo(req, CORS);
  if (negado) return negado;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ erro: "Corpo da requisição inválido (JSON esperado)" }, 400);
  }

  const xml = typeof body.xml === "string" ? body.xml : null;
  const notaJson = body.nota && typeof body.nota === "object"
    ? body.nota as Record<string, unknown>
    : null;
  if (!xml && !notaJson) {
    return json({ erro: "Envie 'xml' (conteúdo do XML da NF-e) ou 'nota' (objeto JSON)" }, 400);
  }

  let nota: NotaParsed;
  if (xml) {
    nota = parseNfeXml(xml);
    if (!nota.chave_acesso && !nota.numero) {
      return json({ erro: "XML não reconhecido como NF-e (chave/numero ausentes)" }, 422);
    }
  } else {
    const n = notaJson!;
    nota = {
      chave_acesso: (n.chave_acesso as string) ?? null,
      numero: (n.numero as string) ?? null,
      serie: (n.serie as string) ?? null,
      modelo: (n.modelo as string) ?? "NF-e",
      tipo: n.tipo === "saida" ? "saida" : "entrada",
      emitente_nome: (n.emitente_nome as string) ?? null,
      emitente_cnpj: (n.emitente_cnpj as string) ?? null,
      destinatario_nome: (n.destinatario_nome as string) ?? null,
      destinatario_cnpj: (n.destinatario_cnpj as string) ?? null,
      valor_total: Number(n.valor_total) || 0,
      data_emissao: (n.data_emissao as string) ?? null,
      natureza_operacao: (n.natureza_operacao as string) ?? null,
    };
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // dedup por chave de acesso
  if (nota.chave_acesso) {
    const { data: existente } = await supabase
      .from("notas_fiscais").select("id, status")
      .eq("chave_acesso", nota.chave_acesso).maybeSingle();
    if (existente) {
      return json({ ok: true, duplicada: true, nota_id: existente.id, status: existente.status });
    }
  }

  const { data: imp } = await supabase.from("importacoes").insert({
    tipo: "nota_xml",
    arquivo_nome: (body.arquivo_nome as string) ?? null,
    total_registros: 1,
  }).select("id").single();

  const { data: notaRow, error: notaErr } = await supabase
    .from("notas_fiscais")
    .insert({
      ...nota,
      status: "recebida",
      origem: "importacao",
      xml_conteudo: xml,
      payload: notaJson,
      importacao_id: imp?.id ?? null,
    })
    .select("id")
    .single();
  if (notaErr || !notaRow) {
    return json({ erro: "Falha ao gravar nota fiscal", detalhe: notaErr?.message }, 500);
  }

  let lancamentoId: string | null = null;
  const gerarLancamento = body.gerar_lancamento !== false; // padrão: gera
  if (gerarLancamento && nota.valor_total > 0) {
    const tipoLanc = nota.tipo === "entrada" ? "despesa" : "receita";
    const { data: lanc, error: lancErr } = await supabase
      .from("lancamentos_financeiros")
      .insert({
        descricao: `NF-e ${nota.numero ?? "s/n"} - ${
          (nota.tipo === "entrada" ? nota.emitente_nome : nota.destinatario_nome) ?? "sem identificação"
        }`,
        tipo: tipoLanc,
        valor: nota.valor_total,
        data_competencia: nota.data_emissao ?? new Date().toISOString().slice(0, 10),
        data_vencimento: (body.data_vencimento as string) ?? null,
        status: "pendente",
        documento: nota.numero,
        categoria_id: (body.categoria_id as string) ?? null,
        conta_id: (body.conta_id as string) ?? null,
        centro_custo_id: (body.centro_custo_id as string) ?? null,
        nota_fiscal_id: notaRow.id,
        importacao_id: imp?.id ?? null,
        origem: "nota",
        ref_externa: nota.chave_acesso ? `nota:${nota.chave_acesso}` : null,
      })
      .select("id")
      .single();
    if (!lancErr && lanc) {
      lancamentoId = lanc.id;
      await supabase.from("notas_fiscais").update({ status: "lancada" }).eq("id", notaRow.id);
    }
  }

  if (imp?.id) {
    await supabase.from("importacoes").update({ importados: 1 }).eq("id", imp.id);
  }

  return json({
    ok: true,
    nota_id: notaRow.id,
    chave_acesso: nota.chave_acesso,
    valor_total: nota.valor_total,
    lancamento_id: lancamentoId,
  });
});
