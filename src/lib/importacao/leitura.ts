// Leitura do arquivo no navegador: CSV (sem abas), XLSX (uma entrada por aba)
// e OFX (convertido em colunas de extrato). Nada é gravado aqui.

import { pontuar, tiposDoModulo, type Modulo } from "@/lib/importacao/tipos";

export type Celula = string | number | null;

export interface AbaLida {
  nome: string;
  cabecalhos: string[];
  linhaCabecalho: number;
  linhas: { linha: number; valores: Celula[] }[];
  tipoDetectado: string | null;
  confianca: "alta" | "baixa" | "nenhuma";
}

export interface ArquivoLido {
  formato: "csv" | "xlsx" | "ofx";
  abas: AbaLida[];
}

function dataIso(d: Date): string {
  const x = new Date(d.getTime() + 60_000); // xlsx às vezes entrega 23:59:xx do dia anterior
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

function celula(v: unknown): Celula {
  if (v == null) return null;
  if (v instanceof Date) return dataIso(v);
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v).trim();
  return s || null;
}

function splitCsv(linha: string, sep: string): string[] {
  const out: string[] = [];
  let atual = "";
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i]!;
    if (c === '"') {
      if (aspas && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else aspas = !aspas;
    } else if (c === sep && !aspas) {
      out.push(atual);
      atual = "";
    } else atual += c;
  }
  out.push(atual);
  return out;
}

function decodificar(buf: ArrayBuffer): string {
  const utf = new TextDecoder("utf-8").decode(buf);
  return utf.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(buf) : utf;
}

function ofxParaMatriz(texto: string): Celula[][] {
  const m: Celula[][] = [["Data", "Lançamento", "Detalhes", "Valor"]];
  for (let bloco of texto.split(/<STMTTRN>/i).slice(1)) {
    bloco = bloco.split(/<\/STMTTRN>/i)[0]!;
    const tag = (n: string) => bloco.match(new RegExp(`<${n}>([^<\\r\\n]+)`, "i"))?.[1]?.trim() ?? "";
    const d = tag("DTPOSTED").match(/(\d{4})(\d{2})(\d{2})/);
    const valor = parseFloat(tag("TRNAMT").replace(",", "."));
    m.push([d ? `${d[1]}-${d[2]}-${d[3]}` : null, tag("TRNTYPE") || null, tag("MEMO") || tag("NAME") || null, Number.isFinite(valor) ? valor : null]);
  }
  return m;
}

function classificar(nome: string, matriz: Celula[][], modulo: Modulo): AbaLida {
  const tipos = tiposDoModulo(modulo);
  let melhor = { linha: -1, tipo: null as string | null, pontos: 0 };
  // o cabeçalho pode não estar na primeira linha (planilhas com título)
  for (let i = 0; i < Math.min(15, matriz.length); i++) {
    const cab = (matriz[i] ?? []).map((c) => String(c ?? "").trim());
    if (cab.filter((c) => c && Number.isNaN(Number(c))).length < 2) continue;
    if (melhor.linha < 0) melhor = { linha: i, tipo: null, pontos: 0 };
    for (const t of tipos) {
      const p = pontuar(cab, t);
      if (p > melhor.pontos) melhor = { linha: i, tipo: t.id, pontos: p };
    }
  }
  const linhaCab = Math.max(0, melhor.linha);
  const brutos = (matriz[linhaCab] ?? []).map((c, i) => String(c ?? "").trim() || `Coluna ${i + 1}`);
  // cabeçalhos repetidos ganham sufixo para não se sobrescreverem
  const vistos: Record<string, number> = {};
  const cabecalhos = brutos.map((h) => {
    vistos[h] = (vistos[h] ?? 0) + 1;
    return vistos[h]! > 1 ? `${h} (${vistos[h]})` : h;
  });
  const linhas = matriz
    .slice(linhaCab + 1)
    .map((valores, i) => ({ linha: linhaCab + i + 2, valores }))
    .filter((l) => l.valores.some((v) => v != null && v !== ""));
  return {
    nome,
    cabecalhos,
    linhaCabecalho: linhaCab + 1,
    linhas,
    tipoDetectado: melhor.tipo,
    confianca: !melhor.tipo ? "nenhuma" : melhor.pontos >= 6 ? "alta" : "baixa",
  };
}

export async function lerArquivo(file: File, modulo: Modulo): Promise<ArquivoLido> {
  const nome = file.name.toLowerCase();
  const buf = await file.arrayBuffer();
  if (nome.endsWith(".xlsx") || nome.endsWith(".xls")) {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(buf, { type: "array", cellDates: true });
    return {
      formato: "xlsx",
      abas: wb.SheetNames.map((n) => {
        const ws = wb.Sheets[n]!;
        const m = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null, blankrows: false });
        return classificar(n, m.map((r) => (r ?? []).map(celula)), modulo);
      }),
    };
  }
  const texto = decodificar(buf);
  if (/OFXHEADER|<OFX/i.test(texto)) return { formato: "ofx", abas: [classificar("OFX", ofxParaMatriz(texto), modulo)] };
  if (!nome.endsWith(".csv") && !nome.endsWith(".txt")) throw new Error("Formato não suportado: envie CSV, XLSX ou OFX");
  const linhas = texto.split(/\r?\n/).filter((l) => l.trim());
  const primeira = linhas[0] ?? "";
  const sep = primeira.includes(";") ? ";" : primeira.includes("\t") ? "\t" : ",";
  const matriz = linhas.map((l) => splitCsv(l, sep).map(celula));
  return { formato: "csv", abas: [classificar("CSV", matriz, modulo)] };
}
