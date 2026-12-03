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
export function caminhoNormalizado(pathname: string, resolverPontos = true): string | null {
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
    if (t === ".." && resolverPontos) partes.pop();
    else partes.push(t);
  }
  return `/${partes.join("/")}`.toLowerCase();
}

const naApi = (c: string) => c === "/api" || c.startsWith("/api/");

/**
 * O caminho normalizado, só quando ele já vinha escrito assim: sem codificação,
 * "." ou "..", barra invertida, barra repetida, espaço nem maiúscula (barra final
 * é aceita). Senão null. As exceções (coletores, próprio perfil) só valem aqui.
 */
export function caminhoLiteral(pathname: string): string | null {
  const p = caminhoNormalizado(pathname);
  return p !== null && pathname.replace(/\/+$/, "") === p ? p : null;
}

/**
 * Nega por padrão: exige login em tudo, menos
 * - as rotas de ingestão dos coletores (lista explícita acima), que têm token próprio;
 * - leitura (GET/HEAD/OPTIONS) de páginas e arquivos fora de /api, que não trazem dado.
 * Caminho com codificação inválida exige login.
 */
export function rotaExigeLogin(pathname: string, metodo = "GET"): boolean {
  const p = caminhoNormalizado(pathname);
  const semResolver = caminhoNormalizado(pathname, false);
  if (p === null || semResolver === null) return true;
  // é rota de API se qualquer leitura do caminho cair em /api, com ou sem resolver
  // ".." (o roteador não resolve ".." codificado dentro de um parâmetro: R1 do ZamRev)
  if (naApi(p) || naApi(semResolver)) {
    // a exceção dos coletores vale só para o caminho escrito como a rota
    if (caminhoLiteral(pathname) === null) return true;
    if (ROTAS_COM_TOKEN_PROPRIO.includes(p)) return false;
    return !PREFIXOS_COM_TOKEN_PROPRIO.some((x) => p.startsWith(x));
  }
  return !METODOS_DE_LEITURA.includes(metodo.toUpperCase());
}

/**
 * Papéis (decisão D8 do Victor, 2026-12-03): operador só lê, gestor grava e
 * altera, só admin apaga. Vale para toda rota que exige login. Exceção: o PATCH
 * de /api/usuarios/<id>, em que a própria rota decide (qualquer papel muda o
 * próprio nome e a própria senha; o resto é de admin).
 * A mesma regra está no banco (migration 20261203140000) para quem chamar o
 * Supabase direto com o token do usuário.
 */
const PAPEIS_QUE_GRAVAM = ["admin", "gestor"];
const ROTA_DO_PROPRIO_PERFIL = /^\/api\/usuarios\/[^/]+$/;

export function papelPermite(papel: string, metodo: string, pathname: string): boolean {
  if (!["admin", "gestor", "operador"].includes(papel)) return false;
  const m = metodo.toUpperCase();
  if (METODOS_DE_LEITURA.includes(m)) return true;
  if (m === "DELETE") return papel === "admin";
  const p = caminhoLiteral(pathname);
  if (m === "PATCH" && p !== null && ROTA_DO_PROPRIO_PERFIL.test(p)) return true;
  return PAPEIS_QUE_GRAVAM.includes(papel);
}

/** Mensagem da recusa por papel (403). */
export function motivoDaRecusa(papel: string, metodo: string): string {
  if (metodo.toUpperCase() === "DELETE") return "Só administradores podem apagar";
  if (papel === "operador") return "O papel operador só consulta: peça a um gestor para gravar";
  return "Seu usuário não tem permissão para esta ação";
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
