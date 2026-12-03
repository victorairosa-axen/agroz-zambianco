// Contas CAPAL (Ajustes › Contas CAPAL): cifra da senha no navegador e
// validação do cadastro. Sem dependência de servidor; usado no navegador e nas
// rotas. A cifra é a mesma de scripts/capal/capal/cofre.py (RSA-OAEP SHA-256
// sobre {"m": matrícula, "s": senha}, formato v1.<id da chave>.<base64>).

export const FORMATO_SENHA_CIFRADA = /^v1\.[0-9a-f]{16}\.[A-Za-z0-9+/=]+$/;
export const MATRICULA_VALIDA = /^[0-9]{1,10}$/;

const OAEP = { name: "RSA-OAEP", hash: "SHA-256" } as const;

function base64ParaBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64.replace(/\s+/g, ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesParaBase64(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** 16 hex do SHA-256 da chave pública (SPKI DER): identifica o par de chaves do coletor. */
export async function idDaChave(spkiBase64: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", base64ParaBytes(spkiBase64));
  return [...new Uint8Array(hash)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

/** Cifra a senha para a máquina do coletor. A senha em claro não sai do navegador. */
export async function cifrarSenha(
  spkiBase64: string,
  matricula: string,
  senha: string,
): Promise<string> {
  const chave = await crypto.subtle.importKey("spki", base64ParaBytes(spkiBase64), OAEP, false, [
    "encrypt",
  ]);
  const texto = new TextEncoder().encode(JSON.stringify({ m: matricula, s: senha }));
  const cifrado = await crypto.subtle.encrypt({ name: "RSA-OAEP" }, chave, texto);
  return `v1.${await idDaChave(spkiBase64)}.${bytesParaBase64(new Uint8Array(cifrado))}`;
}

export interface EntradaConta {
  matricula?: unknown;
  titular?: unknown;
  usuario?: unknown;
  senha_cifrada?: unknown;
  ativa?: unknown;
}

export interface ContaValidada {
  matricula?: string;
  titular?: string | null;
  usuario?: string | null;
  senha_cifrada?: string;
  ativa?: boolean;
}

const textoOpcional = (v: unknown, max: number) => {
  if (v === undefined) return undefined;
  const t = String(v ?? "").trim();
  return t ? t.slice(0, max) : null;
};

/** Confere o cadastro. `nova` exige matrícula e senha; na alteração tudo é opcional.
 *  A senha precisa vir cifrada com a chave atual do coletor. */
export function validarConta(
  e: EntradaConta,
  opcoes: { nova: boolean; chaveIdAtual: string | null },
): { conta: ContaValidada; erros: string[] } {
  const erros: string[] = [];
  const conta: ContaValidada = {};
  if (opcoes.nova) {
    const m = String(e.matricula ?? "").trim();
    if (!MATRICULA_VALIDA.test(m)) erros.push("Matrícula: só números, até 10 dígitos");
    conta.matricula = m;
  }
  const titular = textoOpcional(e.titular, 120);
  if (titular !== undefined) conta.titular = titular;
  const usuario = textoOpcional(e.usuario, 60);
  if (usuario !== undefined) conta.usuario = usuario;
  if (e.ativa !== undefined) {
    if (typeof e.ativa !== "boolean") erros.push("Ativa: use verdadeiro ou falso");
    else conta.ativa = e.ativa;
  }
  if (e.senha_cifrada !== undefined && e.senha_cifrada !== null && e.senha_cifrada !== "") {
    const s = String(e.senha_cifrada);
    if (!FORMATO_SENHA_CIFRADA.test(s))
      erros.push("Senha: envie só a senha cifrada pela tela (nunca em claro)");
    else if (!opcoes.chaveIdAtual)
      erros.push("Chave do coletor não configurada no servidor (CAPAL_CHAVE_PUBLICA)");
    else if (s.split(".")[1] !== opcoes.chaveIdAtual)
      erros.push("Senha cifrada com uma chave antiga: recarregue a página e digite de novo");
    else conta.senha_cifrada = s;
  } else if (opcoes.nova) erros.push("Senha: obrigatória no cadastro");
  return { conta, erros };
}
