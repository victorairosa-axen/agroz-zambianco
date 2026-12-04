import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useLocation,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { MotionConfig, motion } from "motion/react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { Toaster } from "@/components/ui/sonner";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useSessaoObrigatoria } from "@/lib/sessao";
import { MOLA_SUAVE } from "@/visual/movimento";
import { useRecolhido } from "@/visual/useRecolhido";

function NotFoundComponent() {
  return (
    <div className="flex min-h-full items-center justify-center bg-background px-4 py-24">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página não encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          A página que você procura não existe ou foi movida.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Voltar ao início
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-full items-center justify-center bg-background px-4 py-24">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Esta página não carregou
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Algo deu errado do nosso lado. Tente recarregar ou volte para o início.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Tentar novamente
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Início
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Zambianco Agro ERP" },
      { name: "description", content: "Plataforma de Gestão Agrícola" },
      { property: "og:title", content: "Zambianco Agro ERP" },
      { property: "og:description", content: "Plataforma de Gestão Agrícola" },
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400..700&family=Space+Grotesk:wght@500..700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  // No celular o menu vira gaveta; a partir de lg ele fica fixo à esquerda.
  const [menuAberto, setMenuAberto] = useState(false);
  // No desktop o menu recolhe para um trilho de ícones (lembrado no navegador).
  const [recolhido, alternarMenu] = useRecolhido("menu");
  // Todas as telas exigem login, menos a própria tela de login.
  const { pathname } = useLocation();
  const telaDeLogin = pathname === "/login";
  const sessao = useSessaoObrigatoria(!telaDeLogin);

  if (telaDeLogin) {
    return (
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          <Outlet />
          <Toaster />
        </QueryClientProvider>
      </MotionConfig>
    );
  }

  if (sessao.estado !== "com") {
    return (
      <div className="flex h-screen items-center justify-center bg-background font-sans text-sm text-muted-foreground">
        Verificando acesso…
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <div className="flex h-screen overflow-hidden bg-background font-sans text-foreground">
          <motion.div
            className="hidden shrink-0 overflow-hidden border-r border-sidebar-border lg:block"
            initial={false}
            animate={{ width: recolhido ? 68 : 256 }}
            transition={MOLA_SUAVE}
          >
            <Sidebar recolhido={recolhido} aoAlternar={alternarMenu} />
          </motion.div>

          <Sheet open={menuAberto} onOpenChange={setMenuAberto}>
            <SheetContent side="left" className="w-72 border-sidebar-border bg-sidebar p-0">
              <SheetTitle className="sr-only">Menu de navegação</SheetTitle>
              <Sidebar aoNavegar={() => setMenuAberto(false)} />
            </SheetContent>
          </Sheet>

          <div className="flex min-w-0 flex-1 flex-col">
            <TopBar aoAbrirMenu={() => setMenuAberto(true)} />
            <main className="flex-1 overflow-y-auto bg-background p-4 md:p-6">
              {/* Rotas filhas renderizam aqui */}
              <Outlet />
            </main>
          </div>
        </div>
        <Toaster />
      </QueryClientProvider>
    </MotionConfig>
  );
}
