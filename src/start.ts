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

// Toda rota /api/* exige login (token de sessão do Supabase), exceto as rotas
// de ingestão dos coletores, que conferem o próprio token. Ver src/lib/auth.server.ts.
const apiAuthMiddleware = createMiddleware().server(async ({ pathname, request, next }) => {
  const { rotaExigeLogin, exigirUsuario } = await import("./lib/auth.server");
  if (!rotaExigeLogin(pathname)) return next();
  const { ApiError, json } = await import("./lib/db.server");
  try {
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
