import { Link, useLocation } from "@tanstack/react-router";
import {
  BarChart3,
  Calculator,
  FileText,
  Map,
  Package,
  Settings,
  ShieldCheck,
  Sprout,
  Tractor,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ABAS_FINANCEIRO = [
  { name: "Visão geral", aba: "geral" },
  { name: "Extrato e classificação", aba: "extrato" },
  { name: "Contas a pagar", aba: "pagar" },
  { name: "Contas a receber", aba: "receber" },
  { name: "CAPAL", aba: "capal" },
  { name: "Orçamentos", aba: "orcamento" },
  { name: "Financiamentos", aba: "financ" },
  { name: "Notas fiscais", aba: "notas" },
  { name: "Importações", aba: "import" },
];

const ABAS_PRODUCAO = [
  { name: "Visão geral", aba: "geral" },
  { name: "Planejamento", aba: "planejamento" },
  { name: "Orçamento e preparo", aba: "orcamento" },
  { name: "Coleta", aba: "coleta" },
  { name: "Frete", aba: "frete" },
  { name: "Grãos CAPAL", aba: "capal" },
  { name: "Cronograma financeiro", aba: "cronograma" },
  { name: "Importações", aba: "import" },
];

const NAV_ITEMS = [
  { name: "Dashboard", href: "/dashboard", icon: BarChart3 },
  { name: "Financeiro", href: "/financeiro", icon: Calculator },
  { name: "Produção", href: "/producao", icon: Sprout },
  { name: "Patrimônio", href: "/patrimonio", icon: Map },
  { name: "Estoque", href: "/estoque", icon: Package },
  { name: "NF-e Recebidas", href: "/nfe", icon: FileText },
  { name: "Usuários", href: "/usuarios", icon: ShieldCheck },
  { name: "Ajustes", href: "/ajustes", icon: Settings },
] as const;

export function Sidebar({ aoNavegar }: { aoNavegar?: () => void } = {}) {
  const location = useLocation();
  const pathname = location.pathname;
  const abaAtiva =
    pathname.startsWith("/financeiro") && ((location.search as { aba?: string }).aba ?? "geral");
  const abaProducao =
    pathname.startsWith("/producao") && ((location.search as { aba?: string }).aba ?? "geral");

  return (
    <aside className="flex h-full w-full flex-col bg-sidebar">
      <div className="flex h-16 items-center border-b border-sidebar-border px-6">
        <Tractor className="mr-3 h-6 w-6 text-agro-green" />
        <span className="text-lg font-semibold uppercase tracking-wide text-sidebar-foreground">
          AGRO ERP
        </span>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-4 py-6">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;

          return (
            <div key={item.name} className="space-y-1">
              <Link
                onClick={aoNavegar}
                to={item.href}
                className={cn(
                  "flex items-center space-x-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                )}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{item.name}</span>
              </Link>

              {item.href === "/financeiro" && (
                <div className="ml-9 space-y-1 border-l border-sidebar-border/50 pl-2">
                  {ABAS_FINANCEIRO.map((sub) => {
                    const isSubActive = abaAtiva === sub.aba;
                    return (
                      <Link
                        key={sub.aba}
                        onClick={aoNavegar}
                        to="/financeiro"
                        search={{ aba: sub.aba }}
                        className={cn(
                          "block rounded-md px-3 py-1.5 text-[13px] transition-colors",
                          isSubActive
                            ? "bg-sidebar-primary/10 font-bold text-sidebar-primary"
                            : "text-sidebar-foreground/50 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                        )}
                      >
                        {sub.name}
                      </Link>
                    );
                  })}
                  <Link
                    onClick={aoNavegar}
                    to="/funcionarios"
                    className={cn(
                      "block rounded-md px-3 py-1.5 text-[13px] transition-colors",
                      pathname === "/funcionarios"
                        ? "bg-sidebar-primary/10 font-bold text-sidebar-primary"
                        : "text-sidebar-foreground/50 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                    )}
                  >
                    Funcionários
                  </Link>
                </div>
              )}

              {item.href === "/producao" && (
                <div className="ml-9 space-y-1 border-l border-sidebar-border/50 pl-2">
                  {ABAS_PRODUCAO.map((sub) => {
                    const isSubActive = abaProducao === sub.aba;
                    return (
                      <Link
                        key={sub.aba}
                        onClick={aoNavegar}
                        to="/producao"
                        search={{ aba: sub.aba }}
                        className={cn(
                          "block rounded-md px-3 py-1.5 text-[13px] transition-colors",
                          isSubActive
                            ? "bg-sidebar-primary/10 font-bold text-sidebar-primary"
                            : "text-sidebar-foreground/50 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                        )}
                      >
                        {sub.name}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-sidebar-border bg-muted/20 p-4">
        <div className="flex items-center">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sidebar-primary text-xs font-bold uppercase text-sidebar-primary-foreground shadow-sm">
            ZA
          </div>
          <div className="ml-3 overflow-hidden">
            <p className="truncate text-sm font-bold text-sidebar-foreground">Zambianco</p>
            <p className="text-[10px] font-bold uppercase tracking-tighter text-sidebar-foreground/50">
              Administrador
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}
