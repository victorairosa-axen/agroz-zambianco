// Zambianco Agro - Financeiro
// Edge Function: fluxo-api
// Réplica serverless dos endpoints do router FastAPI /financeiro/fluxo,
// usada como fallback automático pelo frontend quando o backend não está
// acessível. Rotas (após /functions/v1/fluxo-api):
//   GET  /dados?ano=2026    POST /extrato       PATCH /extrato/{id}
//   PATCH /previsao         POST /compras       POST /importar (multipart)

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";
import { exigirUsuarioAtivo } from "../_shared/acesso.ts";
import * as XLSX from "npm:xlsx@0.18.5";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

function sb(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}

// ---------- parsers (mesma lógica do backend FastAPI) ----------

function parseBrl(valor: unknown): number {
  let v = String(valor ?? "").trim().replace(/R\$|\s/g, "");
  if (!v) return 0;
  if (/,\d{1,2}$/.test(v)) v = v.replace(/\./g, "").replace(",", ".");
  else v = v.replace(/,/g, "");
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

function parseData(valor: unknown): string | null {
  const s = String(valor ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

interface Linha {
  data: string; historico: string; fornecedor: string; valor: number;
  tipo: string; categoria: string | null; observacao: string | null;
}

function linhasDeMatriz(linhas: unknown[][]): Linha[] {
  const out: Linha[] = [];
  for (const cols0 of linhas) {
    const cols = (cols0 ?? []).map((c) => (c === null || c === undefined ? "" : String(c)));
    if (cols.length < 3) continue;
    const data = parseData(cols[0]);
    if (!data) continue;
    let valor = parseBrl(cols.length > 3 ? cols[3] : cols[2]);
    if (valor === 0 && cols.length === 3) valor = parseBrl(cols[2]);
    if (valor === 0) continue;
    const historico = (cols[1] ?? "").trim();
    const fornecedor = cols.length > 3 ? (cols[2] ?? "").trim() : historico;
    const categoria = cols.length > 5 ? (cols[5] ?? "").trim().toUpperCase() : "";
    const observacao = cols.length > 6 ? (cols[6] ?? "").trim() : "";
    out.push({
      data, historico: historico || "Movimento bancário", fornecedor,
      valor: Math.abs(valor), tipo: valor > 0 ? "entrada" : "saida",
      categoria: categoria || null, observacao: observacao || null,
    });
  }
  return out;
}

function linhasOfx(texto: string): Linha[] {
  const out: Linha[] = [];
  for (const raw of texto.split(/<STMTTRN>/i).slice(1)) {
    const bloco = raw.split(/<\/STMTTRN>/i)[0];
    const tag = (nome: string) => {
      const m = bloco.match(new RegExp(`<${nome}>([^<\\r\\n]+)`, "i"));
      return m ? m[1].trim() : "";
    };
    const valor = parseFloat(tag("TRNAMT").replace(",", "."));
    if (!Number.isFinite(valor) || valor === 0) continue;
    const m = tag("DTPOSTED").match(/(\d{4})(\d{2})(\d{2})/);
    out.push({
      data: m ? `${m[1]}-${m[2]}-${m[3]}` : new Date().toISOString().slice(0, 10),
      historico: tag("TRNTYPE") || "Movimento bancário",
      fornecedor: tag("MEMO") || tag("NAME") || "",
      valor: Math.abs(valor), tipo: valor > 0 ? "entrada" : "saida",
      categoria: null, observacao: null,
    });
  }
  return out;
}

function linhasDoArquivo(nome: string, bytes: Uint8Array): Linha[] {
  if (/\.xlsx$/i.test(nome)) {
    const wb = XLSX.read(bytes, { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const matriz = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false }) as unknown[][];
    return linhasDeMatriz(matriz);
  }
  const texto = new TextDecoder("utf-8").decode(bytes);
  if (/<OFX|OFXHEADER/i.test(texto)) return linhasOfx(texto);
  const sep = texto.split(/\r?\n/)[0]?.includes(";") ? ";" : ",";
  const matriz = texto.split(/\r?\n/).filter((l) => l.trim()).map((l) =>
    l.split(sep).map((c) => c.trim().replace(/^"|"$/g, "")));
  return linhasDeMatriz(matriz);
}

// ---------- handler ----------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  // só usuário logado com perfil ativo (antes a chave pública bastava)
  const negado = await exigirUsuarioAtivo(req, CORS);
  if (negado) return negado;
  const url = new URL(req.url);
  const partes = url.pathname.split("/").filter(Boolean);
  const idx = partes.indexOf("fluxo-api");
  const rota = partes[idx + 1] ?? "";
  const sub = partes[idx + 2] ?? "";
  const db = sb();

  try {
    // ---------- GET /dados ----------
    if (rota === "dados" && req.method === "GET") {
      const ano = Number(url.searchParams.get("ano") ?? 2026);
      const [extrato, prev, capal, financ, regras, cats, contas, imps, compras] = await Promise.all([
        db.from("extrato_lancamentos").select("*")
          .gte("data", `${ano}-01-01`).lte("data", `${ano}-12-31`)
          .order("data").order("created_at").limit(20000),
        db.from("contas_pagar_previsao").select("*").eq("ano", ano).order("grupo"),
        db.from("capal_matriculas").select("*").eq("ano", ano),
        db.from("financiamentos").select("*").order("mes_primeira_parcela"),
        db.from("regras_classificacao").select("*").order("prioridade"),
        db.from("categorias_extrato").select("nome").order("nome"),
        db.from("contas_bancarias").select("*"),
        db.from("importacoes").select("*").order("created_at", { ascending: false }).limit(30),
        db.from("compras_orcamento").select("*").order("created_at", { ascending: false }).limit(50),
      ]);
      if (extrato.error) return json({ detail: extrato.error.message }, 500);

      const grupos: Record<string, { grupo: string; natureza: string | null; meses: number[] }> = {};
      for (const r of prev.data ?? []) {
        grupos[r.grupo] ??= { grupo: r.grupo, natureza: r.natureza, meses: new Array(12).fill(0) };
        grupos[r.grupo].meses[r.mes - 1] = Number(r.valor);
      }
      const mats: Record<string, { matricula: string; meses: number[] }> = {};
      for (const r of capal.data ?? []) {
        mats[r.matricula] ??= { matricula: r.matricula, meses: new Array(12).fill(0) };
        mats[r.matricula].meses[r.mes - 1] = Number(r.valor);
      }
      const regrasComAcertos = (regras.data ?? []).map((regra) => ({
        ...regra,
        acertos: (extrato.data ?? []).filter((r) =>
          (`${r.fornecedor ?? ""} ${r.historico ?? ""}`).toUpperCase().includes(regra.contem.toUpperCase())).length,
      }));

      return json({
        ano, meses: MESES,
        categorias: (cats.data ?? []).map((c) => c.nome),
        contas_bancarias: contas.data ?? [],
        extrato: extrato.data ?? [],
        previsao: Object.values(grupos),
        capal: Object.values(mats),
        financiamentos: financ.data ?? [],
        regras: regrasComAcertos,
        importacoes: imps.data ?? [],
        compras: compras.data ?? [],
      });
    }

    // ---------- POST /extrato ----------
    if (rota === "extrato" && !sub && req.method === "POST") {
      const b = await req.json();
      if (!["entrada", "saida"].includes(b.tipo)) return json({ detail: "tipo deve ser 'entrada' ou 'saida'" }, 422);
      const { data, error } = await db.from("extrato_lancamentos").insert({
        data: b.data, historico: b.historico ?? "Lançamento manual",
        fornecedor: String(b.fornecedor ?? "").toUpperCase(),
        valor: Math.abs(Number(b.valor)), tipo: b.tipo,
        categoria: b.categoria ?? null, observacao: b.observacao ?? null,
        conta_id: b.conta_id ?? null, origem: b.origem ?? "manual",
      }).select().single();
      if (error) return json({ detail: error.message }, 500);
      return json(data, 201);
    }

    // ---------- PATCH /extrato/{id} ----------
    if (rota === "extrato" && sub && req.method === "PATCH") {
      const b = await req.json();
      const { data, error } = await db.from("extrato_lancamentos")
        .update({ categoria: b.categoria ?? null }).eq("id", sub).select();
      if (error) return json({ detail: error.message }, 500);
      if (!data?.length) return json({ detail: "Lançamento não encontrado" }, 404);
      return json(data[0]);
    }

    // ---------- PATCH /previsao ----------
    if (rota === "previsao" && req.method === "PATCH") {
      const b = await req.json();
      const { data, error } = await db.from("contas_pagar_previsao").upsert({
        ano: b.ano, grupo: b.grupo, mes: b.mes, valor: String(b.valor),
      }, { onConflict: "ano,grupo,mes" }).select();
      if (error) return json({ detail: error.message }, 500);
      return json(data?.[0] ?? {});
    }

    // ---------- POST /compras ----------
    if (rota === "compras" && req.method === "POST") {
      const b = await req.json();
      const ano = b.ano ?? 2026;
      const prev = await db.from("contas_pagar_previsao").select("valor").eq("ano", ano).eq("grupo", b.grupo);
      if (!prev.data?.length) return json({ detail: `Grupo desconhecido: ${b.grupo}` }, 404);
      const orcado = prev.data.reduce((a, r) => a + Number(r.valor), 0);
      const compras = await db.from("compras_orcamento").select("valor").eq("grupo", b.grupo);
      const comprometido = (compras.data ?? []).reduce((a, r) => a + Number(r.valor), 0);
      const disponivel = orcado - comprometido;
      const estouro = Number(b.valor) > disponivel;
      if (estouro && !(b.justificativa ?? "").trim()) {
        return json({
          detail: `Estouro de orçamento em ${b.grupo}: disponível R$ ${disponivel.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} e compra de R$ ${Number(b.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}. Justificativa obrigatória.`,
        }, 422);
      }
      const { data, error } = await db.from("compras_orcamento").insert({
        grupo: b.grupo, valor: String(b.valor), justificativa: b.justificativa ?? null, estouro,
      }).select().single();
      if (error) return json({ detail: error.message }, 500);
      return json({ ...data, disponivel_antes: disponivel }, 201);
    }

    // ---------- POST /importar ----------
    if (rota === "importar" && req.method === "POST") {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return json({ detail: "Envie o arquivo no campo 'file'" }, 400);
      if (file.size > 20 * 1024 * 1024) return json({ detail: "Arquivo acima de 20 MB" }, 413);

      const linhas = linhasDoArquivo(file.name, new Uint8Array(await file.arrayBuffer()));
      if (!linhas.length) return json({ detail: "Nenhuma transação reconhecida no arquivo" }, 422);

      const regras = (await db.from("regras_classificacao").select("*").order("prioridade")).data ?? [];
      const categoriasValidas = new Set(
        ((await db.from("categorias_extrato").select("nome")).data ?? []).map((c) => c.nome),
      );
      let auto = 0;
      for (const linha of linhas) {
        if (linha.categoria && !categoriasValidas.has(linha.categoria)) {
          linha.observacao = `${linha.observacao ?? ""} [categoria original: ${linha.categoria}]`.trim();
          linha.categoria = null;
        }
        if (!linha.categoria) {
          const alvo = `${linha.fornecedor} ${linha.historico}`.toUpperCase();
          for (const regra of regras) {
            if (alvo.includes(regra.contem.toUpperCase())) {
              linha.categoria = regra.categoria;
              auto++;
              break;
            }
          }
        }
      }

      const imp = (await db.from("importacoes").insert({
        tipo: "extrato_csv", arquivo_nome: file.name, total_registros: linhas.length,
        detalhes: { origem: "fluxo-api", classificadas_auto: auto },
      }).select().single()).data;

      const { data: inseridas, error } = await db.from("extrato_lancamentos").insert(
        linhas.map((l) => ({ ...l, valor: String(l.valor), origem: "importacao", importacao_id: imp?.id ?? null })),
      ).select();
      if (error) return json({ detail: error.message }, 500);
      const semCategoria = (inseridas ?? []).filter((r) => !r.categoria).length;
      if (imp?.id) await db.from("importacoes").update({ importados: inseridas?.length ?? 0 }).eq("id", imp.id);

      return json({
        importacao_id: imp?.id ?? null, arquivo: file.name, linhas: linhas.length,
        importadas: inseridas?.length ?? 0, classificadas_automaticamente: auto, sem_categoria: semCategoria,
      }, 201);
    }

    return json({ detail: `Rota desconhecida: ${req.method} /${rota}` }, 404);
  } catch (e) {
    return json({ detail: `Erro interno: ${(e as Error).message}` }, 500);
  }
});
