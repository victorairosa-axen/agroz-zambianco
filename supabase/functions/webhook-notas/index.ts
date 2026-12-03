// Zambianco Agro - Financeiro
// Edge Function: webhook-notas
// Endpoint para serviços internos enviarem notas fiscais automaticamente
// (recebimento automático de notas). Aceita uma nota ou um lote.
//
// POST { nota: {...} }  |  { notas: [{...}, ...] }  |  { xml: "<nfeProc>..." }
//
// Segurança: o secret ZAMBIANCO_WEBHOOK_TOKEN é obrigatório e o header
// 'x-webhook-token' precisa bater com ele (sem o secret, a função recusa tudo:
// revisão de 2026-12-03, achado 5).

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-webhook-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/** Compara em tempo constante. */
function tokenIgual(recebido: string, esperado: string): boolean {
  const a = new TextEncoder().encode(recebido);
  const b = new TextEncoder().encode(esperado);
  let dif = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) dif |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return dif === 0;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function xmlTag(xml: string, tag: string): string | null {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? m[1].trim() : null;
}

interface NotaIn {
  chave_acesso?: string;
  numero?: string;
  serie?: string;
  modelo?: string;
  tipo?: string;
  emitente_nome?: string;
  emitente_cnpj?: string;
  destinatario_nome?: string;
  destinatario_cnpj?: string;
  valor_total?: number | string;
  data_emissao?: string;
  natureza_operacao?: string;
  gerar_lancamento?: boolean;
}

function parseNfeXml(xml: string): NotaIn {
  const chaveMatch = xml.match(/Id\s*=\s*"NFe(\d{44})"/i) ??
    xml.match(/<chNFe>(\d{44})<\/chNFe>/i);
  const emitBlock = xmlTag(xml, "emit") ?? "";
  const destBlock = xmlTag(xml, "dest") ?? "";
  const totalBlock = xmlTag(xml, "ICMSTot") ?? xml;
  const dh = xmlTag(xml, "dhEmi") ?? xmlTag(xml, "dEmi");
  const tpNF = xmlTag(xmlTag(xml, "ide") ?? "", "tpNF");
  return {
    chave_acesso: chaveMatch ? chaveMatch[1] : undefined,
    numero: xmlTag(xml, "nNF") ?? undefined,
    serie: xmlTag(xml, "serie") ?? undefined,
    modelo: xmlTag(xml, "mod") === "65" ? "NFC-e" : "NF-e",
    tipo: tpNF === "1" ? "entrada" : "saida",
    emitente_nome: xmlTag(emitBlock, "xNome") ?? undefined,
    emitente_cnpj: (xmlTag(emitBlock, "CNPJ") ?? xmlTag(emitBlock, "CPF")) ?? undefined,
    destinatario_nome: xmlTag(destBlock, "xNome") ?? undefined,
    destinatario_cnpj: (xmlTag(destBlock, "CNPJ") ?? xmlTag(destBlock, "CPF")) ?? undefined,
    valor_total: parseFloat(xmlTag(totalBlock, "vNF") ?? "0") || 0,
    data_emissao: dh ? dh.slice(0, 10) : undefined,
    natureza_operacao: xmlTag(xml, "natOp") ?? undefined,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Método não permitido" }, 405);

  const tokenEsperado = Deno.env.get("ZAMBIANCO_WEBHOOK_TOKEN");
  if (!tokenEsperado) return json({ erro: "Webhook desativado: secret não configurado" }, 503);
  if (!tokenIgual(req.headers.get("x-webhook-token") ?? "", tokenEsperado)) {
    return json({ erro: "Token do webhook inválido" }, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ erro: "Corpo da requisição inválido (JSON esperado)" }, 400);
  }

  const notas: NotaIn[] = [];
  let xmlOriginal: string | null = null;
  if (typeof body.xml === "string") {
    xmlOriginal = body.xml;
    notas.push(parseNfeXml(body.xml));
  } else if (Array.isArray(body.notas)) {
    for (const n of body.notas) if (n && typeof n === "object") notas.push(n as NotaIn);
  } else if (body.nota && typeof body.nota === "object") {
    notas.push(body.nota as NotaIn);
  }
  if (notas.length === 0) {
    return json({ erro: "Envie 'nota', 'notas' (lote) ou 'xml' (NF-e)" }, 400);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: imp } = await supabase.from("importacoes").insert({
    tipo: "webhook",
    arquivo_nome: (body.origem_servico as string) ?? "webhook",
    total_registros: notas.length,
  }).select("id").single();

  let importadas = 0, duplicadas = 0, erros = 0;
  const resultados: unknown[] = [];

  for (const n of notas) {
    const chave = n.chave_acesso ?? null;
    if (chave) {
      const { data: existente } = await supabase
        .from("notas_fiscais").select("id").eq("chave_acesso", chave).maybeSingle();
      if (existente) {
        duplicadas++;
        resultados.push({ chave_acesso: chave, duplicada: true, nota_id: existente.id });
        continue;
      }
    }

    const tipo = n.tipo === "saida" ? "saida" : "entrada";
    const valorTotal = Number(n.valor_total) || 0;
    const { data: notaRow, error: notaErr } = await supabase
      .from("notas_fiscais")
      .insert({
        chave_acesso: chave,
        numero: n.numero ?? null,
        serie: n.serie ?? null,
        modelo: n.modelo ?? "NF-e",
        tipo,
        emitente_nome: n.emitente_nome ?? null,
        emitente_cnpj: n.emitente_cnpj ?? null,
        destinatario_nome: n.destinatario_nome ?? null,
        destinatario_cnpj: n.destinatario_cnpj ?? null,
        valor_total: valorTotal,
        data_emissao: n.data_emissao ?? null,
        natureza_operacao: n.natureza_operacao ?? null,
        status: "recebida",
        origem: "webhook",
        xml_conteudo: xmlOriginal,
        payload: n as Record<string, unknown>,
        importacao_id: imp?.id ?? null,
      })
      .select("id")
      .single();

    if (notaErr || !notaRow) {
      erros++;
      resultados.push({ chave_acesso: chave, erro: notaErr?.message });
      continue;
    }

    let lancamentoId: string | null = null;
    if (n.gerar_lancamento !== false && valorTotal > 0) {
      const { data: lanc } = await supabase
        .from("lancamentos_financeiros")
        .insert({
          descricao: `NF-e ${n.numero ?? "s/n"} - ${
            (tipo === "entrada" ? n.emitente_nome : n.destinatario_nome) ?? "recebida via serviço interno"
          }`,
          tipo: tipo === "entrada" ? "despesa" : "receita",
          valor: valorTotal,
          data_competencia: n.data_emissao ?? new Date().toISOString().slice(0, 10),
          status: "pendente",
          documento: n.numero ?? null,
          nota_fiscal_id: notaRow.id,
          importacao_id: imp?.id ?? null,
          origem: "webhook",
          ref_externa: chave ? `nota:${chave}` : null,
        })
        .select("id")
        .single();
      if (lanc) {
        lancamentoId = lanc.id;
        await supabase.from("notas_fiscais").update({ status: "lancada" }).eq("id", notaRow.id);
      }
    }

    importadas++;
    resultados.push({ chave_acesso: chave, nota_id: notaRow.id, lancamento_id: lancamentoId });
  }

  if (imp?.id) {
    await supabase.from("importacoes").update({
      importados: importadas, duplicados: duplicadas, erros,
      detalhes: { resultados },
    }).eq("id", imp.id);
  }

  return json({
    ok: true,
    importacao_id: imp?.id ?? null,
    recebidas: notas.length,
    importadas, duplicadas, erros,
    resultados,
  });
});
