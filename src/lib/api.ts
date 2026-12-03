/** Acesso à API do ERP.
 *
 * Todos os endpoints são servidos pelo próprio app (rotas de servidor do
 * TanStack Start em /api/*), que consulta o Supabase no servidor — não há
 * mais serviço de backend separado (Railway).
 *
 * Toda chamada leva o token da sessão do usuário logado; sem sessão válida a
 * API responde 401 e o app volta para a tela de login. */

import { supabase } from "@/integrations/supabase/client";

export function apiBaseUrl(): string {
  return "/api";
}

/** Cabeçalho Authorization com o token da sessão atual (vazio fora do navegador). */
export async function cabecalhoSessao(): Promise<Record<string, string>> {
  if (typeof window === "undefined") return {};
  const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function irParaLogin() {
  if (typeof window === "undefined" || window.location.pathname === "/login") return;
  const volta = window.location.pathname + window.location.search;
  window.location.assign(`/login?volta=${encodeURIComponent(volta)}`);
}

async function tratarResposta<T>(response: Response): Promise<T> {
  if (!response.ok) {
    if (response.status === 401) irParaLogin();
    let errorMessage = `Erro na requisição à API (${response.status})`;
    try {
      const errorData = (await response.json()) as { detail?: string };
      errorMessage = errorData.detail || errorMessage;
    } catch {
      // Falha ao parsear JSON de erro
    }
    const erro = new Error(errorMessage) as Error & { status?: number };
    erro.status = response.status;
    throw erro;
  }
  // Respostas 204 No Content não têm corpo
  if (response.status === 204) {
    return {} as T;
  }
  return response.json() as Promise<T>;
}

export async function apiFetch<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl()}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(await cabecalhoSessao()),
      ...(options?.headers || {}),
    },
  });
  return tratarResposta<T>(response);
}

/** Envia FormData (multipart/form-data) sem Content-Type fixo — o browser define o boundary. */
export async function apiUpload<T>(endpoint: string, formData: FormData): Promise<T> {
  const response = await fetch(`${apiBaseUrl()}${endpoint}`, {
    method: "POST",
    headers: await cabecalhoSessao(),
    body: formData,
  });
  return tratarResposta<T>(response);
}
