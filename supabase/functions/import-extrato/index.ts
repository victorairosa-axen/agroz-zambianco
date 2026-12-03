// Zambianco Agro - Financeiro
// Edge Function: import-extrato
// Importa extratos bancários (OFX ou CSV) e gera lançamentos financeiros
// com deduplicação por FITID/hash (ref_externa).
//
// POST { conta_id, formato: 'ofx' | 'csv', conteudo: string, arquivo_nome?: string }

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

interface Tx {
  data: string;
  valor: number; // positivo = crédito, negativo = débito
  descricao: string;
  refExterna: string | null;
  documento?: string;
}

function parseOfxDate(s: string): string {
  const m = s.match(/(\d{4})(\d{2})(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : new Date().toISOString().slice(0, 10);
}

function parseOfx(text: string): Tx[] {
  const txs: Tx[] = [];
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  for (const raw of blocks) {
    const block = raw.split(/<\/STMTTRN>/i)[0];
    const tag = (name: string): string => {
      const m = block.match(new RegExp(`<${name}>([^<\\r\\n]+)`, "i"));
      return m ? m[1].trim() : "";
    };
    const valor = parseFloat(tag("TRNAMT").replace(",", "."));
    if (!Number.isFinite(valor) || valor === 0) continue;
    txs.push({
      data: parseOfxDate(tag("DTPOSTED")),
      valor,
      descricao: tag("MEMO") || tag("NAME") || "Movimento bancário",
      refExterna: tag("FITID") || null,
      documento: tag("CHECKNUM") || undefined,
    });
  }
  return txs;
}

function parseBrDate(s: string): string | null {
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

function parseBrNumber(s: string): number {
  let v = s.trim().replace(/[R$\s]/g, "");
  if (/,\d{1,2}$/.test(v)) v = v.replace(/\./g, "").replace(",", ".");
  else v = v.replace(/,/g, "");
  return parseFloat(v);
}

// CSV com colunas: data; descricao; valor  (separador ; ou , — cabeçalho opcional)
function parseCsv(text: string): Tx[] {
  const txs: Tx[] = [];
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return txs;
  const sep = lines[0].includes(";") ? ";" : ",";
  for (const line of lines) {
    const cols = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
    if (cols.length < 3) continue;
    const data = parseBrDate(cols[0]);
    if (!data) continue; // pula cabeçalho e linhas inválidas
    const valor = parseBrNumber(cols[2]);
    if (!Number.isFinite(valor) || valor === 0) continue;
    txs.push({ data, valor, descricao: cols[1] || "Movimento bancário", refExterna: null });
  }
  return txs;
}

async function sha1(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Método não permitido" }, 405);

  // só usuário logado com perfil ativo (antes a chave pública bastava)
  const negado = await exigirUsuarioAtivo(req, CORS);
  if (negado) return negado;

  let body: {
    conta_id?: string;
    formato?: string;
    conteudo?: string;
    arquivo_nome?: string;
  };
  try {
    body = await req.json();
  } catch {
    return json({ erro: "Corpo da requisição inválido (JSON esperado)" }, 400);
  }

  const { conta_id, formato, conteudo, arquivo_nome } = body;
  if (!conta_id || !formato || !conteudo) {
    return json({ erro: "Campos obrigatórios: conta_id, formato ('ofx'|'csv'), conteudo" }, 400);
  }
  if (!["ofx", "csv"].includes(formato)) {
    return json({ erro: "Formato inválido: use 'ofx' ou 'csv'" }, 400);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: conta, error: contaErr } = await supabase
    .from("contas").select("id, nome").eq("id", conta_id).single();
  if (contaErr || !conta) return json({ erro: "Conta não encontrada" }, 404);

  const txs = formato === "ofx" ? parseOfx(conteudo) : parseCsv(conteudo);
  if (txs.length === 0) {
    return json({ erro: "Nenhuma transação reconhecida no arquivo enviado" }, 422);
  }

  const { data: imp, error: impErr } = await supabase
    .from("importacoes")
    .insert({
      tipo: formato === "ofx" ? "extrato_ofx" : "extrato_csv",
      arquivo_nome: arquivo_nome ?? null,
      conta_id,
      total_registros: txs.length,
    })
    .select("id")
    .single();
  if (impErr || !imp) return json({ erro: "Falha ao registrar importação", detalhe: impErr?.message }, 500);

  let importados = 0, duplicados = 0, erros = 0;
  const errosDetalhe: string[] = [];

  for (const tx of txs) {
    const refBase = tx.refExterna ??
      (await sha1(`${tx.data}|${tx.valor}|${tx.descricao}`));
    const ref = `extrato:${conta_id}:${refBase}`;
    const { error } = await supabase.from("lancamentos_financeiros").insert({
      descricao: tx.descricao,
      tipo: tx.valor >= 0 ? "receita" : "despesa",
      valor: Math.abs(tx.valor),
      data_competencia: tx.data,
      data_pagamento: tx.data,
      status: "efetivado",
      conta_id,
      documento: tx.documento ?? null,
      origem: "extrato",
      ref_externa: ref,
      importacao_id: imp.id,
    });
    if (!error) importados++;
    else if (error.code === "23505") duplicados++; // já importado antes
    else { erros++; errosDetalhe.push(error.message); }
  }

  await supabase.from("importacoes").update({
    importados, duplicados, erros,
    detalhes: errosDetalhe.length ? { erros: errosDetalhe.slice(0, 20) } : null,
  }).eq("id", imp.id);

  return json({
    ok: true,
    importacao_id: imp.id,
    conta: conta.nome,
    total_registros: txs.length,
    importados, duplicados, erros,
  });
});
