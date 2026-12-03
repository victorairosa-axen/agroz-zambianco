/** Regras de acesso sem dependência de servidor (testáveis). */

/** Rotas /api que não usam login: cada uma confere o seu token de coletor.
 *  É a lista explícita de exceções; todo o resto de /api exige login. */
const ROTAS_COM_TOKEN_PROPRIO = ["/api/nfe/sincronizar", "/api/capal/sincronizar"];
const PREFIXOS_COM_TOKEN_PROPRIO = ["/api/capal/coletor/"];
/** Métodos que só leem página ou arquivo estático (fora de /api não há dado). */
const METODOS_DE_LEITURA = ["GET", "HEAD", "OPTIONS"];

/**
 * Caminho como o roteador pode enxergá-lo: decodificado, com barras unidas,
 * "." e ".." resolvidos e em minúsculas (o roteador não diferencia maiúsculas).
 * Devolve null quando a codificação é inválida.
 */
export function caminhoNormalizado(pathname: string): string | null {
  let p = pathname;
  for (let i = 0; i < 3; i++) {
    let d: string;
    try {
      d = decodeURIComponent(p);
    } catch {
      return null;
    }
    if (d === p) break;
    p = d;
  }
  const partes: string[] = [];
  for (const s of p.replace(/\\/g, "/").split("/")) {
    const t = s.trim();
    if (!t || t === ".") continue;
    if (t === "..") partes.pop();
    else partes.push(t);
  }
  return `/${partes.join("/")}`.toLowerCase();
}

/**
 * Nega por padrão: exige login em tudo, menos
 * - as rotas de ingestão dos coletores (lista explícita acima), que têm token próprio;
 * - leitura (GET/HEAD/OPTIONS) de páginas e arquivos fora de /api, que não trazem dado.
 * Caminho com codificação inválida exige login.
 */
export function rotaExigeLogin(pathname: string, metodo = "GET"): boolean {
  const p = caminhoNormalizado(pathname);
  if (p === null) return true;
  if (p === "/api" || p.startsWith("/api/")) {
    if (ROTAS_COM_TOKEN_PROPRIO.includes(p)) return false;
    return !PREFIXOS_COM_TOKEN_PROPRIO.some((x) => p.startsWith(x));
  }
  return !METODOS_DE_LEITURA.includes(metodo.toUpperCase());
}

/** Compara dois segredos em tempo constante. */
export function segredosBatem(recebido: string, esperado: string): boolean {
  if (!esperado) return false;
  const a = new TextEncoder().encode(recebido);
  const b = new TextEncoder().encode(esperado);
  let dif = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) dif |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return dif === 0;
}
