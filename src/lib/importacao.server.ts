/** Validação e gravação do assistente de importação (Financeiro e Produção).
 *
 *  O navegador lê o arquivo e envia as linhas já mapeadas; aqui cada linha é
 *  convertida, validada e comparada com o banco por chave de negócio. A mesma
 *  validação roda de novo na confirmação — nada é gravado sem passar por ela. */

import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError, ok } from "@/lib/db.server";
import { paraData, paraNumero } from "@/components/producao/formato";
import { aplicarRegras, type LinhaExtrato } from "@/lib/fluxo.server";
import { derivarDoses, proximaOrdem } from "@/lib/producao.server";
import {
  MESES_CHAVE,
  tipoPorId,
  type ContextoImportacao,
  type LinhaEnviada,
  type LinhaValidada,
  type ResumoValidacao,
  type ResultadoImportacao,
  type TipoImportacao,
} from "@/lib/importacao/tipos";

const txt = (v: unknown) => {
  const s = v == null ? "" : String(v).trim();
  return s || null;
};
const up = (v: unknown) => (txt(v) ?? "").toUpperCase();
const num = (v: unknown): number | null =>
  typeof v === "number" ? (Number.isFinite(v) ? v : null) : paraNumero(String(v ?? ""));
const dat = (v: unknown) => paraData(String(v ?? ""));
const int = (v: unknown) => {
  const n = num(v);
  return n == null ? null : Math.round(n);
};

interface Item {
  linha: number;
  aba?: string | undefined;
  rotulo?: string | undefined;
  erros: string[];
  avisos: string[];
  registro: Record<string, unknown>;
  chave: string;
}

export async function matriculasAutorizadas(sb: SupabaseClient): Promise<string[]> {
  const [a, b] = await Promise.all([
    sb.from("capal_matriculas").select("matricula").then(ok),
    sb.from("producao_colheita").select("matricula").not("matricula", "is", null).then(ok),
  ]);
  return [...new Set([...a, ...b].map((r) => String(r.matricula).trim()).filter(Boolean))].sort();
}

/** Expande formato largo (JAN…DEZ) ou longo (mês + valor) em itens por mês. */
function porMes(l: LinhaEnviada, base: Omit<Item, "registro" | "chave" | "rotulo">) {
  const d = l.dados;
  const saida: { mes: number; valor: number | null; bruto: unknown }[] = [];
  const largo = MESES_CHAVE.some((m) => d[m] != null && d[m] !== "");
  if (largo) {
    MESES_CHAVE.forEach((m, i) => {
      if (d[m] != null && d[m] !== "") saida.push({ mes: i + 1, valor: num(d[m]), bruto: d[m] });
    });
  } else {
    const mes = int(d["mes"]);
    if (!mes || mes < 1 || mes > 12) base.erros.push("Mês ausente ou inválido (1 a 12)");
    saida.push({ mes: mes ?? 0, valor: num(d["valor"]), bruto: d["valor"] });
  }
  return saida;
}

async function converter(
  sb: SupabaseClient,
  tipo: TipoImportacao,
  linhas: LinhaEnviada[],
  ctx: ContextoImportacao,
  matricula: string | null,
): Promise<Item[]> {
  const itens: Item[] = [];
  const autorizadas = tipo.usaMatricula ? await matriculasAutorizadas(sb) : [];
  if (tipo.usaMatricula && !matricula) throw new ApiError(422, "Selecione a matrícula da importação");
  if (tipo.usaMatricula && !autorizadas.includes(matricula!))
    throw new ApiError(403, `Matrícula ${matricula} não está autorizada`);
  if (tipo.usaSafra) {
    if (!ctx.safra_id) throw new ApiError(422, "Selecione a safra de destino");
    const s = await sb.from("producao_safras").select("id").eq("id", ctx.safra_id).maybeSingle();
    if (!s.data) throw new ApiError(404, "Safra de destino não encontrada");
  }

  const glebas = new Map<string, { id: string; area_ha: number; area_alq: number; imovel: string; cultivar: string | null }>();
  if (tipo.usaSafra) {
    for (const g of ok(
      await sb
        .from("producao_glebas")
        .select("id,codigo,area_ha,area_alq,imovel,cultivar")
        .eq("producao_safra_id", ctx.safra_id!),
    ))
      glebas.set(String(g.codigo).toUpperCase(), {
        id: g.id as string,
        area_ha: Number(g.area_ha),
        area_alq: Number(g.area_alq),
        imovel: g.imovel as string,
        cultivar: g.cultivar as string | null,
      });
  }

  for (const l of linhas) {
    const d = l.dados;
    const erros: string[] = [];
    const avisos: string[] = [];
    const push = (registro: Record<string, unknown>, chave: string, rotulo?: string, e = erros, a = avisos) =>
      itens.push({ linha: l.linha, aba: l.aba, rotulo, erros: [...e], avisos: [...a], registro, chave });

    // matrícula da linha não pode divergir da escolhida
    if (tipo.usaMatricula && txt(d["matricula"]) && txt(d["matricula"]) !== matricula)
      erros.push(`Linha pertence à matrícula ${txt(d["matricula"])}, não à ${matricula}`);

    switch (tipo.id) {
      case "extrato": {
        const data = dat(d["data"]);
        if (!data) erros.push(`Data inválida: "${d["data"] ?? ""}"`);
        let valor = num(d["valor"]);
        if (valor == null || valor === 0) erros.push(`Valor inválido: "${d["valor"] ?? ""}"`);
        const t = up(d["tipo"]);
        if (valor != null && /^(D|DEB|SAIDA|SAÍDA)/.test(t)) valor = -Math.abs(valor);
        if (valor != null && /^(C|CRED|ENTRADA)/.test(t)) valor = Math.abs(valor);
        const historico = txt(d["historico"]) ?? "Movimento bancário";
        const fornecedor = txt(d["fornecedor"]) ?? historico;
        const tipoMov = (valor ?? 0) > 0 ? "entrada" : "saida";
        const reg = {
          data,
          historico,
          fornecedor,
          valor: Math.abs(valor ?? 0),
          tipo: tipoMov,
          categoria: txt(d["categoria"])?.toUpperCase() ?? null,
          observacao: txt(d["observacao"]),
          conta_id: ctx.conta_id ?? null,
        };
        push(reg, chaveExtrato(reg));
        break;
      }
      case "contas_pagar":
      case "contas_receber_capal": {
        const ano = int(d["ano"]) ?? ctx.ano ?? null;
        if (!ano || ano < 2000 || ano > 2100) erros.push("Ano ausente ou inválido");
        const grupo = tipo.id === "contas_pagar" ? up(d["grupo"]) : txt(d["matricula"]) ?? matricula ?? null;
        if (tipo.id === "contas_pagar" && !grupo) erros.push("Grupo ausente");
        for (const m of porMes(l, { linha: l.linha, erros, avisos })) {
          const e = [...erros];
          if (m.valor == null) e.push(`Valor inválido em ${MESES_CHAVE[m.mes - 1]?.toUpperCase() ?? "mês"}: "${m.bruto ?? ""}"`);
          const reg =
            tipo.id === "contas_pagar"
              ? { ano, grupo, natureza: txt(d["natureza"]), mes: m.mes, valor: m.valor }
              : { ano, matricula: grupo, mes: m.mes, valor: m.valor };
          push(reg, `${ano}|${grupo ?? ""}|${m.mes}`, `${grupo ?? "CONSOLIDADO"} · ${MESES_CHAVE[m.mes - 1]?.toUpperCase()}`, e);
        }
        break;
      }
      case "titulos_pagar":
      case "titulos_receber": {
        const valor_titulo = num(d["valor_titulo"]);
        if (valor_titulo == null || valor_titulo <= 0) erros.push(`Valor do título inválido: "${d["valor_titulo"] ?? ""}"`);
        const data_emissao = d["data_emissao"] ? dat(d["data_emissao"]) : null;
        if (d["data_emissao"] && !data_emissao) erros.push(`Emissão inválida: "${d["data_emissao"]}"`);
        const data_vencimento = d["data_vencimento"] ? dat(d["data_vencimento"]) : null;
        if (d["data_vencimento"] && !data_vencimento) erros.push(`Vencimento inválido: "${d["data_vencimento"]}"`);
        const temPago = d["valor_pago"] != null && d["valor_pago"] !== "";
        const temPend = d["valor_pendente"] != null && d["valor_pendente"] !== "";
        let pago = temPago ? num(d["valor_pago"]) : null;
        let pend = temPend ? num(d["valor_pendente"]) : null;
        if (temPago && pago == null) erros.push(`Valor pago inválido: "${d["valor_pago"]}"`);
        if (temPend && pend == null) erros.push(`Valor pendente inválido: "${d["valor_pendente"]}"`);
        const st = txt(d["status"]);
        const stN = (st ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const vt = valor_titulo ?? 0;
        if (pago == null && pend == null) {
          if (/(pago|quitad|liquidad|recebid|baixad)/.test(stN)) { pago = vt; pend = 0; }
          else { pago = 0; pend = vt; avisos.push("Sem valor pago/pendente — considerado totalmente em aberto"); }
        } else if (pago == null) pago = Math.max(0, vt - (pend ?? 0));
        else if (pend == null) pend = Math.max(0, vt - pago);
        if (pago! < 0 || pend! < 0) erros.push("Valores pago/pendente não podem ser negativos");
        if (vt && Math.abs(pago! + pend! - vt) > 0.01) avisos.push("Pago + pendente difere do valor do título — mantidos como no arquivo");
        const contraparte = txt(d["contraparte"])?.toUpperCase() ?? null;
        const documento = txt(d["documento"])?.toUpperCase() ?? null;
        if (!contraparte && !documento) erros.push("Informe o documento ou o " + (tipo.id === "titulos_pagar" ? "fornecedor" : "cliente"));
        const situacao = pend! <= 0.005 ? "quitado" : pago! > 0.005 ? "parcial" : "pendente";
        const reg = {
          tipo: tipo.id === "titulos_pagar" ? "pagar" : "receber",
          contraparte, documento, descricao: txt(d["descricao"]), data_emissao, data_vencimento,
          valor_titulo: vt, valor_pago: Math.round(pago! * 100) / 100, valor_pendente: Math.round(pend! * 100) / 100,
          status_original: st, situacao, matricula_origem: txt(d["matricula"]),
        } as Record<string, unknown>;
        reg["chave"] = chaveTitulo(reg);
        push(reg, reg["chave"] as string, [documento, contraparte].filter(Boolean).join(" · "));
        break;
      }
      case "glebas": {
        const codigo = up(d["codigo"]);
        if (!codigo) erros.push("Código da gleba ausente");
        const imovel = txt(d["imovel"]);
        if (!imovel) erros.push("Imóvel ausente");
        const area_ha = num(d["area_ha"]);
        if (area_ha == null || area_ha <= 0) erros.push(`Área (ha) inválida: "${d["area_ha"] ?? ""}"`);
        let area_alq = num(d["area_alq"]);
        if (area_alq == null && area_ha) {
          area_alq = Math.round((area_ha / 2.42) * 10000) / 10000;
          avisos.push("Área em alqueires calculada (ha ÷ 2,42)");
        }
        let proposito: string | null = up(d["proposito"]) || null;
        if (proposito && !["CONSUMO", "SEMENTE", "COBERTURA", "COMERCIAL"].includes(proposito)) {
          avisos.push(`Propósito "${proposito}" não reconhecido — ficará em branco`);
          proposito = null;
        }
        push(
          {
            producao_safra_id: ctx.safra_id,
            codigo,
            imovel,
            talhao: txt(d["talhao"]),
            area_ha,
            area_alq,
            especie: txt(d["especie"])?.toUpperCase() ?? null,
            cultivar: txt(d["cultivar"]),
            proposito,
          },
          codigo,
        );
        break;
      }
      case "aplicacoes": {
        const cod = up(d["gleba_codigo"]);
        const g = glebas.get(cod);
        if (!g) erros.push(cod ? `Gleba ${cod} não existe nesta safra — importe as glebas antes` : "Gleba ausente");
        const preco = num(d["preco"]);
        const dose = num(d["dose_ha"]);
        if (preco == null || preco < 0) erros.push(`Preço inválido: "${d["preco"] ?? ""}"`);
        if (dose == null || dose < 0) erros.push(`Dose/ha inválida: "${d["dose_ha"] ?? ""}"`);
        const nome = txt(d["nome_comercial"]);
        if (!nome) erros.push("Produto ausente");
        const data_aplicacao = d["data_aplicacao"] ? dat(d["data_aplicacao"]) : null;
        if (d["data_aplicacao"] && !data_aplicacao) erros.push(`Data da aplicação inválida: "${d["data_aplicacao"]}"`);
        const vencimento = d["vencimento"] ? dat(d["vencimento"]) : null;
        if (d["vencimento"] && !vencimento) erros.push(`Vencimento inválido: "${d["vencimento"]}"`);
        let status = (txt(d["status"]) ?? "planejado").toLowerCase();
        if (!["planejado", "aplicado", "pago"].includes(status)) {
          avisos.push(`Situação "${status}" não reconhecida — ficará como planejado`);
          status = "planejado";
        }
        const base = {
          gleba_id: g?.id ?? null,
          aplicacao: int(d["aplicacao"]),
          data_aplicacao,
          ingrediente_ativo: txt(d["ingrediente_ativo"]),
          nome_comercial: nome,
          preco: preco ?? 0,
          unidade_medida: txt(d["unidade_medida"]),
          dose_ha: dose ?? 0,
          empresa: txt(d["empresa"])?.toUpperCase() ?? null,
          vencimento,
          status,
        };
        const reg = g ? derivarDoses(base, g.area_ha, g.area_alq) : base;
        push(reg, chaveAplicacao(reg), cod);
        break;
      }
      case "colheita": {
        const data = dat(d["data"]);
        if (!data) erros.push(`Data inválida: "${d["data"] ?? ""}"`);
        const liq = num(d["peso_liquido"]);
        if (liq == null || liq <= 0) erros.push(`Peso líquido inválido: "${d["peso_liquido"] ?? ""}"`);
        let bruto = num(d["peso_bruto"]);
        if (bruto == null && liq) bruto = liq;
        if (bruto != null && liq != null && bruto < liq) erros.push("Peso bruto menor que o líquido");
        const umid = d["umidade"] != null && d["umidade"] !== "" ? num(d["umidade"]) : null;
        if (umid != null && (umid < 0 || umid > 100)) erros.push(`Umidade fora de 0–100%: ${umid}`);
        const cod = up(d["gleba_codigo"]) || null;
        const g = cod ? glebas.get(cod) : undefined;
        if (cod && !g) avisos.push(`Gleba ${cod} não encontrada na safra — romaneio ficará sem vínculo`);
        const reg = {
          producao_safra_id: ctx.safra_id,
          gleba_id: g?.id ?? null,
          gleba_codigo: cod,
          viagem: int(d["viagem"]),
          data,
          cultura: txt(d["cultura"])?.toUpperCase() ?? null,
          proposito: txt(d["proposito"])?.toUpperCase() ?? null,
          peso_bruto: bruto ?? 0,
          peso_liquido: liq ?? 0,
          umidade: umid,
          placa: txt(d["placa"])?.toUpperCase() ?? null,
          motorista: txt(d["motorista"]),
          cultivar: txt(d["cultivar"]) ?? g?.cultivar ?? null,
          imovel: txt(d["imovel"]) ?? g?.imovel ?? null,
          destino: txt(d["destino"]),
          romaneio: txt(d["romaneio"]),
          matricula,
        };
        push(reg, chaveColheita(reg));
        break;
      }
      case "frete": {
        const placa = up(d["placa"]);
        if (!placa) erros.push("Placa ausente");
        const peso = num(d["peso_total"]);
        if (peso == null || peso <= 0) erros.push(`Peso total inválido: "${d["peso_total"] ?? ""}"`);
        const ton = (peso ?? 0) / 1000;
        let vt = num(d["valor_tonelada"]);
        let total = num(d["valor_total"]);
        if (vt == null && total != null && ton) vt = total / ton;
        if (total == null && vt != null) total = vt * ton;
        if (vt == null && total == null) erros.push("Informe o valor por tonelada ou o valor total");
        push(
          {
            producao_safra_id: ctx.safra_id,
            placa,
            motorista: txt(d["motorista"]),
            pesos_por_cultura: {},
            peso_total: peso ?? 0,
            toneladas: Math.round(ton * 1000) / 1000,
            valor_tonelada: Math.round((vt ?? 0) * 100) / 100,
            valor_total: Math.round((total ?? 0) * 100) / 100,
          },
          placa,
        );
        break;
      }
      default:
        throw new ApiError(422, `Tipo de dado "${tipo.rotulo}" ainda não pode ser gravado`);
    }
  }
  return itens;
}

const nrm = (s: unknown) => String(s ?? "").trim().toUpperCase().replace(/\s+/g, " ");
/** Mesmo título = mesmo documento/contraparte/vencimento/valor/matrícula de origem (pagamentos não mudam a chave). */
const chaveTitulo = (r: Record<string, unknown>) =>
  [nrm(r["documento"]), nrm(r["contraparte"]), r["data_vencimento"] ?? "", Number(r["valor_titulo"]).toFixed(2), nrm(r["matricula_origem"])].join("|");
const chaveExtrato = (r: Record<string, unknown>) =>
  [r["conta_id"] ?? "", r["data"], r["tipo"], Number(r["valor"]).toFixed(2), nrm(r["historico"]), nrm(r["fornecedor"])].join("|");
const chaveAplicacao = (r: Record<string, unknown>) =>
  [r["gleba_id"], r["aplicacao"] ?? "", nrm(r["nome_comercial"]), r["data_aplicacao"] ?? "", Number(r["dose_ha"]).toFixed(4), Number(r["preco"]).toFixed(4)].join("|");
const chaveColheita = (r: Record<string, unknown>) =>
  r["romaneio"]
    ? `R|${nrm(r["romaneio"])}`
    : ["D", r["data"], nrm(r["placa"]), Number(r["peso_liquido"]).toFixed(2), r["viagem"] ?? ""].join("|");

/** Chaves já gravadas no destino (para marcar "já existente"). */
async function chavesExistentes(
  sb: SupabaseClient,
  tipo: TipoImportacao,
  itens: Item[],
  ctx: ContextoImportacao,
): Promise<Set<string>> {
  const s = new Set<string>();
  const validos = itens.filter((i) => !i.erros.length);
  if (!validos.length) return s;
  switch (tipo.id) {
    case "extrato": {
      const datas = validos.map((i) => i.registro["data"] as string).sort();
      let q = sb
        .from("extrato_lancamentos")
        .select("data,tipo,valor,historico,fornecedor,conta_id")
        .gte("data", datas[0]!)
        .lte("data", datas[datas.length - 1]!)
        .limit(50000);
      q = ctx.conta_id ? q.eq("conta_id", ctx.conta_id) : q.is("conta_id", null);
      for (const r of ok(await q)) s.add(chaveExtrato(r));
      break;
    }
    case "contas_pagar":
      for (const r of ok(await sb.from("contas_pagar_previsao").select("ano,grupo,mes")))
        s.add(`${r.ano}|${String(r.grupo).toUpperCase()}|${r.mes}`);
      break;
    case "contas_receber_capal":
      for (const r of ok(await sb.from("capal_matriculas").select("ano,matricula,mes")))
        s.add(`${r.ano}|${r.matricula ?? ""}|${r.mes}`);
      break;
    case "titulos_pagar":
    case "titulos_receber": {
      const chaves = validos.map((i) => i.chave);
      for (let k = 0; k < chaves.length; k += 200)
        for (const r of ok(
          await sb.from("titulos_financeiros").select("chave")
            .eq("tipo", tipo.id === "titulos_pagar" ? "pagar" : "receber").in("chave", chaves.slice(k, k + 200)),
        ))
          s.add(r.chave as string);
      break;
    }
    case "glebas":
      for (const r of ok(await sb.from("producao_glebas").select("codigo").eq("producao_safra_id", ctx.safra_id!)))
        s.add(String(r.codigo).toUpperCase());
      break;
    case "aplicacoes": {
      const ids = [...new Set(validos.map((i) => i.registro["gleba_id"] as string))];
      for (const r of ok(
        await sb
          .from("producao_aplicacoes")
          .select("gleba_id,aplicacao,nome_comercial,data_aplicacao,dose_ha,preco")
          .in("gleba_id", ids),
      ))
        s.add(chaveAplicacao(r));
      break;
    }
    case "colheita":
      for (const r of ok(
        await sb
          .from("producao_colheita")
          .select("romaneio,data,placa,peso_liquido,viagem")
          .eq("producao_safra_id", ctx.safra_id!),
      ))
        s.add(chaveColheita(r));
      break;
    case "frete":
      for (const r of ok(await sb.from("producao_frete").select("placa").eq("producao_safra_id", ctx.safra_id!)))
        s.add(String(r.placa).toUpperCase());
      break;
  }
  return s;
}

export interface EntradaValidacao {
  modulo: string;
  tipo: string;
  matricula?: string | null;
  contexto?: ContextoImportacao;
  linhas: LinhaEnviada[];
}

export async function validar(sb: SupabaseClient, e: EntradaValidacao) {
  const tipo = tipoPorId(e.tipo);
  if (!tipo || tipo.modulo !== e.modulo) throw new ApiError(422, "Tipo de dado inválido para este módulo");
  if (!tipo.suportado) throw new ApiError(422, tipo.faltando ?? "Tipo ainda não suportado");
  if (!Array.isArray(e.linhas) || !e.linhas.length) throw new ApiError(422, "Nenhuma linha para validar");
  if (e.linhas.length > 10000) throw new ApiError(413, "Limite de 10.000 linhas por importação");
  const ctx = e.contexto ?? {};
  const matricula = txt(e.matricula);
  const itens = await converter(sb, tipo, e.linhas, ctx, matricula);

  // categorias do extrato: desconhecida vira aviso; regras classificam o restante
  if (tipo.id === "extrato") {
    const validas = new Set(ok(await sb.from("categorias_extrato").select("nome")).map((c) => c.nome as string));
    for (const i of itens) {
      const cat = i.registro["categoria"] as string | null;
      if (cat && !validas.has(cat)) {
        i.avisos.push(`Categoria "${cat}" não existe — linha ficará sem categoria`);
        i.registro["observacao"] = `${i.registro["observacao"] ?? ""} [categoria original: ${cat}]`.trim();
        i.registro["categoria"] = null;
      }
    }
    const regras = ok(await sb.from("regras_classificacao").select("contem,categoria").order("prioridade"));
    aplicarRegras(itens.map((i) => i.registro as unknown as LinhaExtrato), regras as { contem: string; categoria: string }[]);
    for (const i of itens) if (!i.registro["categoria"]) i.avisos.push("Sem categoria — revisar no extrato");
  }

  const existentes = await chavesExistentes(sb, tipo, itens, ctx);
  const vistos = new Map<string, number>();
  const linhas: LinhaValidada[] = itens.map((i) => {
    let status: LinhaValidada["status"];
    const motivos = [...i.erros];
    if (i.erros.length) status = "invalido";
    else if (existentes.has(i.chave)) {
      status = "existente";
      motivos.push("Já existe no sistema — será ignorado");
    } else if (vistos.has(i.chave)) {
      status = "duplicado";
      motivos.push(`Repete a linha ${vistos.get(i.chave)} do arquivo — será ignorado`);
    } else {
      status = i.avisos.length ? "revisao" : "novo";
      motivos.push(...i.avisos);
    }
    if (!i.erros.length && !vistos.has(i.chave)) vistos.set(i.chave, i.linha);
    return { linha: i.linha, aba: i.aba, rotulo: i.rotulo, status, motivos, registro: i.registro };
  });
  const resumo: ResumoValidacao = { total: linhas.length, novo: 0, revisao: 0, existente: 0, duplicado: 0, invalido: 0 };
  for (const l of linhas) resumo[l.status]++;
  return { tipo, linhas, resumo };
}

const TABELA: Record<string, string> = {
  extrato: "extrato_lancamentos",
  contas_pagar: "contas_pagar_previsao",
  contas_receber_capal: "capal_matriculas",
  titulos_pagar: "titulos_financeiros",
  titulos_receber: "titulos_financeiros",
  glebas: "producao_glebas",
  aplicacoes: "producao_aplicacoes",
  colheita: "producao_colheita",
  frete: "producao_frete",
};

export interface EntradaConfirmacao extends EntradaValidacao {
  chave_envio: string;
  arquivo: { nome: string; formato: string; tamanho: number; abas?: string[] };
  excluidas?: { linha: number; aba?: string; justificativa: string }[];
  usuario?: string | null;
}

export async function confirmar(sb: SupabaseClient, e: EntradaConfirmacao): Promise<ResultadoImportacao> {
  if (!e.chave_envio) throw new ApiError(422, "Envio sem identificador");
  // reenvio do mesmo clique: devolve o resultado já gravado
  const anterior = await sb.from("importacoes").select("*").eq("chave_envio", e.chave_envio).maybeSingle();
  if (anterior.data) {
    const res = (anterior.data.detalhes as { resultado?: ResultadoImportacao } | null)?.resultado;
    if (res) return res;
    throw new ApiError(409, "Esta importação já está em processamento");
  }

  const { tipo, linhas } = await validar(sb, e);
  const excl = new Map((e.excluidas ?? []).map((x) => [`${x.aba ?? ""}#${x.linha}`, x.justificativa]));
  for (const x of e.excluidas ?? [])
    if (!x.justificativa?.trim()) throw new ApiError(422, `Informe a justificativa para excluir a linha ${x.linha}`);
  const foiExcluida = (l: LinhaValidada) => excl.has(`${l.aba ?? ""}#${l.linha}`);
  const invalidasPendentes = linhas.filter((l) => l.status === "invalido" && !foiExcluida(l));
  if (invalidasPendentes.length)
    throw new ApiError(
      422,
      `${invalidasPendentes.length} registro(s) inválido(s) ainda não foram corrigidos nem excluídos`,
    );

  const gravar = linhas.filter((l) => (l.status === "novo" || l.status === "revisao") && !foiExcluida(l));
  const formato = e.arquivo.formato.toLowerCase();
  const imp = await sb
    .from("importacoes")
    .insert({
      tipo: formato === "ofx" ? "extrato_ofx" : formato === "xlsx" ? "planilha_xlsx" : "planilha_csv",
      arquivo_nome: e.arquivo.nome,
      total_registros: linhas.length,
      modulo: e.modulo,
      tipo_dado: tipo.id,
      destino: tipo.destino,
      matricula: txt(e.matricula),
      usuario: e.usuario ?? null,
      status: "processando",
      chave_envio: e.chave_envio,
      detalhes: { origem: e.modulo === "financeiro" ? "fluxo" : "producao", conta_id: e.contexto?.conta_id ?? null, safra_id: e.contexto?.safra_id ?? null, abas: e.arquivo.abas ?? [], tamanho: e.arquivo.tamanho },
    })
    .select()
    .single();
  if (imp.error) {
    if (imp.error.code === "23505") throw new ApiError(409, "Esta importação já foi enviada");
    throw new ApiError(500, imp.error.message);
  }
  const impId = imp.data.id as string;

  const rejeitadas = linhas
    .filter((l) => l.status === "invalido" || foiExcluida(l))
    .map((l) => ({
      linha: l.linha,
      aba: l.aba,
      motivos: foiExcluida(l) ? [`Excluída pelo usuário: ${excl.get(`${l.aba ?? ""}#${l.linha}`)}`, ...l.motivos] : l.motivos,
      dados: l.registro,
    }));
  const duplicados = linhas.filter((l) => (l.status === "existente" || l.status === "duplicado") && !foiExcluida(l)).length;

  let importados = 0;
  let erro: string | undefined;
  try {
    const registros = gravar.map((l) => ({ ...l.registro }));
    if (tipo.id.startsWith("titulos_")) for (const r of registros) r["importacao_id"] = impId;
    if (tipo.id === "extrato") for (const r of registros) Object.assign(r, { origem: "importacao", importacao_id: impId });
    if (tipo.id === "aplicacoes") {
      const ordens: Record<string, number> = {};
      for (const r of registros) {
        const g = r["gleba_id"] as string;
        ordens[g] ??= await proximaOrdem(sb, "producao_aplicacoes", "gleba_id", g);
        r["ordem"] = ordens[g]++;
      }
    }
    if (tipo.id === "glebas") {
      let ordem = await proximaOrdem(sb, "producao_glebas", "producao_safra_id", e.contexto!.safra_id!);
      for (const r of registros) r["ordem"] = ordem++;
    }
    for (let i = 0; i < registros.length; i += 500) {
      const parte = registros.slice(i, i + 500);
      const r = await sb.from(TABELA[tipo.id]!).insert(parte).select("id");
      if (r.error) throw new Error(r.error.message);
      importados += r.data.length;
    }
  } catch (err) {
    erro = (err as Error).message;
  }

  const resultado: ResultadoImportacao = {
    importacao_id: impId,
    status: erro ? "falhou" : "concluida",
    destino: tipo.destino,
    importados,
    duplicados,
    rejeitados: rejeitadas.length,
    revisao: gravar.filter((l) => l.status === "revisao").length,
    excluidos: excl.size,
    erro,
    rejeitadas: rejeitadas.slice(0, 2000),
  };
  await sb
    .from("importacoes")
    .update({
      importados,
      duplicados,
      erros: rejeitadas.length,
      status: resultado.status,
      detalhes: { ...(imp.data.detalhes as object), resultado: { ...resultado, rejeitadas: resultado.rejeitadas.slice(0, 300) } },
    })
    .eq("id", impId);
  return resultado;
}
