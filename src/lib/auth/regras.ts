/** Regras de acesso sem dependência de servidor (testáveis). */

/** Rotas que não usam login: cada uma confere o seu token de coletor. */
const ROTAS_COM_TOKEN_PROPRIO = ["/api/nfe/sincronizar", "/api/capal/sincronizar"];
const PREFIXOS_COM_TOKEN_PROPRIO = ["/api/capal/coletor/"];

export function rotaExigeLogin(pathname: string): boolean {
  if (!pathname.startsWith("/api/")) return false;
  if (ROTAS_COM_TOKEN_PROPRIO.includes(pathname.replace(/\/+$/, ""))) return false;
  return !PREFIXOS_COM_TOKEN_PROPRIO.some((p) => pathname.startsWith(p));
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
