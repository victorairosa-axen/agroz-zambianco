// Conversão entre o que se digita numa planilha em português e o que a API espera.
// Sem JSX de propósito: são as funções que filtram cada tecla digitada nas grades
// de Produção, e ficam isoladas para poderem ser testadas sozinhas.

/** Lê o número como quem digita numa planilha em português.
 *
 *  "1.234,56" → 1234.56 (vírgula decimal, ponto de milhar)
 *  "1.000"    → 1000    (ponto separando milhar — não é "um vírgula zero")
 *  "2.5"      → 2.5     (ponto decimal, para quem está acostumado ao teclado)
 */
export function paraNumero(texto: string): number | null {
  const limpo = String(texto ?? "")
    .trim()
    .replace(/R\$|\s/g, "");
  if (!limpo) return null;

  let normalizado: string;
  if (limpo.includes(",")) {
    // a vírgula manda: os pontos são separadores de milhar
    normalizado = limpo.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(limpo)) {
    // só pontos, todos agrupando três dígitos: milhar
    normalizado = limpo.replace(/\./g, "");
  } else {
    normalizado = limpo;
  }
  const n = Number(normalizado);
  return Number.isFinite(n) ? n : null;
}

/** Aceita dd/mm/aaaa, dd-mm-aaaa e aaaa-mm-dd; devolve ISO. */
export function paraData(texto: string): string | null {
  const t = String(texto ?? "").trim();
  if (!t) return null;
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2]!.padStart(2, "0")}-${m[3]!.padStart(2, "0")}`;
  m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (m) {
    const ano = m[3]!.length === 2 ? `20${m[3]}` : m[3]!;
    return `${ano}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  }
  return null;
}

export const dataBr = (iso: string | null | undefined) =>
  iso ? iso.slice(0, 10).split("-").reverse().join("/") : "";

export const fmtNum = (v: unknown, dec = 2) => {
  const n = Number(v);
  if (v === null || v === undefined || v === "" || Number.isNaN(n)) return "";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
};
