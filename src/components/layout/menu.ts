// Árvore do menu, comum ao menu lateral (computador) e à barra de baixo (celular).
// Submenus são a mesma rota com `?aba=`; a primeira subaba é a aba padrão da tela.
import {
  ArrowDownToLine,
  ArrowRightLeft,
  ArrowUpFromLine,
  BarChart3,
  Calculator,
  ChartPie,
  CalendarRange,
  ClipboardList,
  FileCheck2,
  FileText,
  Fuel,
  Gauge,
  Handshake,
  KeyRound,
  Landmark,
  Layers,
  Map,
  Package,
  PackageCheck,
  PackagePlus,
  PiggyBank,
  ReceiptText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sprout,
  Tractor,
  Truck,
  Upload,
  Users,
  Wallet,
  Warehouse,
  Wheat,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type Rota =
  | "/dashboard"
  | "/financeiro"
  | "/nfe"
  | "/funcionarios"
  | "/producao"
  | "/patrimonio"
  | "/estoque"
  | "/usuarios"
  | "/ajustes";

/** Subaba do menu: abre a tela já na aba (`?aba=`). `icon` é o que aparece na barra de baixo. */
export type Sub = { name: string; aba: string; icon: LucideIcon };
/** `curto` é o rótulo da barra de baixo e da folha "Mais". */
export type Item = { name: string; curto: string; href: Rota; icon: LucideIcon; subs?: Sub[] };

/**
 * Menu agrupado pelo que a pessoa faz:
 * - Finanças: dinheiro, notas e folha;
 * - Operação: lavoura, máquinas e insumos;
 * - Sistema: acessos e ajustes.
 */
export const GRUPOS: { titulo: string | null; itens: Item[] }[] = [
  {
    titulo: null,
    itens: [{ name: "Dashboard", curto: "Dashboard", href: "/dashboard", icon: BarChart3 }],
  },
  {
    titulo: "Finanças",
    itens: [
      {
        name: "Financeiro",
        curto: "Financeiro",
        href: "/financeiro",
        icon: Calculator,
        subs: [
          { name: "Visão geral", aba: "geral", icon: ChartPie },
          { name: "Extrato e classificação", aba: "extrato", icon: ReceiptText },
          { name: "Contas a pagar", aba: "pagar", icon: ArrowUpFromLine },
          { name: "Contas a receber", aba: "receber", icon: ArrowDownToLine },
          { name: "CAPAL", aba: "capal", icon: Handshake },
          { name: "Orçamentos", aba: "orcamento", icon: PiggyBank },
          { name: "Financiamentos", aba: "financ", icon: Landmark },
          { name: "Notas fiscais", aba: "notas", icon: FileText },
          { name: "Importações", aba: "import", icon: Upload },
        ],
      },
      {
        name: "NF-e Recebidas",
        curto: "NF-e",
        href: "/nfe",
        icon: FileText,
        subs: [
          { name: "Notas recebidas", aba: "notas", icon: FileCheck2 },
          { name: "Certificados", aba: "certificados", icon: KeyRound },
        ],
      },
      {
        name: "Funcionários e folha",
        curto: "Funcionários",
        href: "/funcionarios",
        icon: Users,
        subs: [
          { name: "Funcionários", aba: "funcionarios", icon: Users },
          { name: "Folha de pagamento", aba: "folha", icon: Wallet },
        ],
      },
    ],
  },
  {
    titulo: "Operação",
    itens: [
      {
        name: "Produção",
        curto: "Produção",
        href: "/producao",
        icon: Sprout,
        subs: [
          { name: "Visão geral", aba: "geral", icon: ChartPie },
          { name: "Planejamento", aba: "planejamento", icon: ClipboardList },
          { name: "Orçamento e preparo", aba: "orcamento", icon: Calculator },
          { name: "Coleta", aba: "coleta", icon: Wheat },
          { name: "Frete", aba: "frete", icon: Truck },
          { name: "Grãos CAPAL", aba: "capal", icon: Warehouse },
          { name: "Cronograma financeiro", aba: "cronograma", icon: CalendarRange },
          { name: "Importações", aba: "import", icon: Upload },
        ],
      },
      {
        name: "Patrimônio e frota",
        curto: "Patrimônio",
        href: "/patrimonio",
        icon: Map,
        subs: [
          { name: "Fazendas e talhões", aba: "propriedades", icon: Layers },
          { name: "Máquinas", aba: "maquinas", icon: Tractor },
          { name: "Manutenção", aba: "manutencao", icon: Wrench },
          { name: "Abastecimentos", aba: "abastecimentos", icon: Fuel },
          { name: "Horímetro", aba: "horimetro", icon: Gauge },
          { name: "Compras", aba: "compras", icon: ShoppingCart },
          { name: "IPVA e seguro", aba: "documentos", icon: ShieldCheck },
          { name: "Custos", aba: "custos", icon: BarChart3 },
        ],
      },
      {
        name: "Estoque",
        curto: "Estoque",
        href: "/estoque",
        icon: Package,
        subs: [
          { name: "Estoque", aba: "estoque", icon: PackageCheck },
          { name: "Insumos apropriados", aba: "apropriados", icon: ArrowRightLeft },
          { name: "Cadastro de insumos", aba: "cadastro", icon: PackagePlus },
          { name: "Estoque agrícola", aba: "agricola", icon: Sprout },
          { name: "Compras da loja", aba: "loja", icon: ShoppingCart },
          { name: "Notas manuais", aba: "notas", icon: ReceiptText },
        ],
      },
    ],
  },
  {
    titulo: "Sistema",
    itens: [
      { name: "Usuários", curto: "Usuários", href: "/usuarios", icon: ShieldCheck },
      { name: "Ajustes", curto: "Ajustes", href: "/ajustes", icon: Settings },
    ],
  },
];

export const ITENS: Item[] = GRUPOS.flatMap((g) => g.itens);

/** Barra de baixo, nível 1 (o quinto botão é "Mais"). */
export const PRINCIPAIS: Rota[] = ["/dashboard", "/financeiro", "/producao", "/estoque"];
/** Folha "Mais", na ordem do pedido. */
export const NO_MAIS: Rota[] = ["/nfe", "/funcionarios", "/patrimonio", "/usuarios", "/ajustes"];

export const itemDa = (href: Rota): Item => ITENS.find((i) => i.href === href)!;

/** Seção do menu em que a pessoa está (`/patrimonio/maquinas/1` também é Patrimônio). */
export function secaoDoCaminho(pathname: string): Item | undefined {
  return ITENS.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
}

/** Subaba ativa: a da URL, se for uma das subabas; senão, a primeira (padrão da tela). */
export function subAtiva(item: Item | undefined, aba: unknown): Sub | undefined {
  if (!item?.subs) return undefined;
  return item.subs.find((s) => s.aba === aba) ?? item.subs[0];
}
