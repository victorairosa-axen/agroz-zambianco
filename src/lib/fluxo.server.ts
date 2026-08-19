/** Parsing de extratos bancários (XLSX, CSV, OFX) e regras de classificação
 *  — mesma lógica do antigo backend FastAPI (routers/fluxo.py). */

import * as XLSX from "xlsx";
import { ApiError } from "@/lib/db.server";

export const MESES = [
  "JAN",
  "FEV",
  "MAR",
  "ABR",
  "MAI",
  "JUN",
  "JUL",
  "AGO",
  "SET",
  "OUT",
  "NOV",
  "DEZ",
];

export interface LinhaExtrato {
  data: string;
  historico: string;
  fornecedor: string;
  valor: number;
  tipo: "entrada" | "saida";
  categoria: string | null;
  observacao: string | null;
}

export function parseBrl(valor: unknown): number {
  let v = String(valor ?? "")
    .trim()
    .replace(/R\$|\s/g, "");
  if (!v) return 0;
  if (/,\d{1,2}$/.test(v)) v = v.replace(/\./g, "").replace(",", ".");
  else v = v.replace(/,/g, "");
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

export function parseData(valor: unknown): string | null {
  const s = String(valor ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return null;
}

function linhasDeMatriz(linhas: string[][]): LinhaExtrato[] {
  const resultado: LinhaExtrato[] = [];
  for (const cols of linhas) {
    if (cols.length < 3) continue;
    const dataIso = parseData(cols[0]);
    if (!dataIso) continue; // cabeçalho ou linha inválida
    let valor = parseBrl(cols.length > 3 ? cols[3] : cols[2]);
    // fallback p/ CSV simples: data; descricao; valor
    if (valor === 0 && cols.length === 3) valor = parseBrl(cols[2]);
    if (valor === 0) continue;
    const historico = (cols[1] ?? "").trim();
    const fornecedor = cols.length > 3 ? (cols[2] ?? "").trim() : historico;
    const categoria = cols.length > 5 ? (cols[5] ?? "").trim().toUpperCase() : "";
    const observacao = cols.length > 6 ? (cols[6] ?? "").trim() : "";
    resultado.push({
      data: dataIso,
      historico: historico || "Movimento bancário",
      fornecedor,
      valor: Math.abs(valor),
      tipo: valor > 0 ? "entrada" : "saida",
      categoria: categoria || null,
      observacao: observacao || null,
    });
  }
  return resultado;
}

function linhasOfx(texto: string): LinhaExtrato[] {
  const resultado: LinhaExtrato[] = [];
  for (let bloco of texto.split(/<STMTTRN>/i).slice(1)) {
    bloco = bloco.split(/<\/STMTTRN>/i)[0]!;
    const tag = (nome: string): string => {
      const m = bloco.match(new RegExp(`<${nome}>([^<\\r\\n]+)`, "i"));
      return m ? m[1]!.trim() : "";
    };
    const valor = parseFloat(tag("TRNAMT").replace(",", "."));
    if (!Number.isFinite(valor) || valor === 0) continue;
    const m = tag("DTPOSTED").match(/(\d{4})(\d{2})(\d{2})/);
    const dataIso = m ? `${m[1]}-${m[2]}-${m[3]}` : new Date().toISOString().slice(0, 10);
    resultado.push({
      data: dataIso,
      historico: tag("TRNTYPE") || "Movimento bancário",
      fornecedor: tag("MEMO") || tag("NAME") || "",
      valor: Math.abs(valor),
      tipo: valor > 0 ? "entrada" : "saida",
      categoria: null,
      observacao: null,
    });
  }
  return resultado;
}

/** Extrai linhas normalizadas de CSV, OFX ou XLSX de extrato bancário.
 *
 * Mapeamento (formato do banco): Data; Lançamento (histórico); Detalhes
 * (fornecedor); Valor (sinal define entrada/saída); Tipo Lançamento;
 * Categoria; Descrição (observação). */
export function linhasDoArquivo(nome: string, conteudo: Uint8Array): LinhaExtrato[] {
  const nomeLower = (nome || "").toLowerCase();

  if (nomeLower.endsWith(".xlsx")) {
    const wb = XLSX.read(conteudo, { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]!];
    if (!ws) throw new ApiError(422, "Planilha vazia");
    const matriz = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false });
    return linhasDeMatriz(
      matriz.map((row) => (row ?? []).map((c) => (c == null ? "" : String(c)))),
    );
  }

  const texto = new TextDecoder("utf-8", { fatal: false }).decode(conteudo);
  if (/OFXHEADER|<OFX/i.test(texto)) return linhasOfx(texto);

  const primeiraLinha = texto.split(/\r?\n/)[0] ?? "";
  const sep = primeiraLinha.includes(";") ? ";" : ",";
  const matriz = texto
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => splitCsv(l, sep));
  return linhasDeMatriz(matriz);
}

/** Split de linha CSV respeitando aspas duplas. */
function splitCsv(linha: string, sep: string): string[] {
  const out: string[] = [];
  let atual = "";
  let emAspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i]!;
    if (c === '"') {
      if (emAspas && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else {
        emAspas = !emAspas;
      }
    } else if (c === sep && !emAspas) {
      out.push(atual);
      atual = "";
    } else {
      atual += c;
    }
  }
  out.push(atual);
  return out;
}

/** Classifica automaticamente linhas sem categoria. Retorna nº classificado. */
export function aplicarRegras(
  linhas: LinhaExtrato[],
  regras: { contem: string; categoria: string }[],
): number {
  let classificadas = 0;
  for (const linha of linhas) {
    if (linha.categoria) continue;
    const alvo = `${linha.fornecedor ?? ""} ${linha.historico ?? ""}`.toUpperCase();
    for (const regra of regras) {
      if (alvo.includes(regra.contem.toUpperCase())) {
        linha.categoria = regra.categoria;
        classificadas++;
        break;
      }
    }
  }
  return classificadas;
}
