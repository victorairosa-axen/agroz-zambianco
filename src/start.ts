import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

// Nega por padrão: toda rota /api/* (em qualquer grafia: maiúsculas, %2F, //, ..)
// e toda gravação fora de /api exigem login (token de sessão do Supabase). Exceções:
// as rotas de ingestão dos coletores, que conferem o próprio token, e a leitura de
// páginas e arquivos. Ver src/lib/auth/regras.ts.
// Depois do login, basta o perfil ativo: não há papel nos dados (a gestão de
// usuários confere admin na própria rota /api/usuarios).
const apiAuthMiddleware = createMiddleware().server(async ({ pathname, request, next }) => {
  const { rotaExigeLogin, exigirUsuario } = await import("./lib/auth.server");
  // decide pelo caminho recebido e pelo da URL crua: basta um exigir login
  const bruto = new URL(request.url).pathname;
  const livre = !rotaExigeLogin(pathname, request.method) && !rotaExigeLogin(bruto, request.method);
  if (livre) return next();
  const { ApiError, json } = await import("./lib/db.server");
  try {
    // sem sessão: 401; perfil inexistente ou inativo: 403
    await exigirUsuario(request);
  } catch (e) {
    if (e instanceof ApiError) return json({ detail: e.detail }, e.status);
    throw e;
  }
  return next();
});

export const startInstance = createStart(() => ({
  requestMiddleware: [errorMiddleware, csrfMiddleware, apiAuthMiddleware],
}));
