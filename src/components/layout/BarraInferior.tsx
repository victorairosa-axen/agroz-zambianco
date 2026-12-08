import { Link, useLocation } from "@tanstack/react-router";
import { LayoutGroup, motion } from "motion/react";
import { ChevronLeft, ChevronRight, Ellipsis, LayoutGrid } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { Balao, usePressionar } from "@/visual/Balao";
import { MOLA } from "@/visual/movimento";
import {
  NO_MAIS,
  PRINCIPAIS,
  itemDa,
  secaoDoCaminho,
  subAtiva,
  type Item,
  type Rota,
  type Sub,
} from "./menu";

/**
 * Barra de baixo do celular (abaixo de lg). Dois níveis:
 * - principal: Dashboard, Financeiro, Produção, Estoque e Mais (folha com o resto);
 * - subabas da seção aberta, só ícone (o ativo mostra o nome), com o 1º botão voltando ao principal.
 * Segurar um ícone mostra o nome sem navegar; toque curto navega. A troca de aba continua `?aba=`.
 */
export function BarraInferior() {
  const location = useLocation();
  const secao = secaoDoCaminho(location.pathname);
  const aba = (location.search as { aba?: unknown }).aba;
  // seção em que a pessoa pediu para ver o nível principal (botão de grade)
  const [principalEm, setPrincipalEm] = useState<Rota | null>(null);
  const [maisAberto, setMaisAberto] = useState(false);
  const mostrarSubs = !!secao?.subs && principalEm !== secao.href;

  return (
    <nav
      aria-label={mostrarSubs && secao ? `Abas de ${secao.name}` : "Menu principal"}
      className="barra-inferior lg:hidden"
    >
      {mostrarSubs && secao?.subs ? (
        <NivelSubs
          secao={secao}
          subs={secao.subs}
          ativa={subAtiva(secao, aba)}
          aoVoltar={() => setPrincipalEm(secao.href)}
        />
      ) : (
        <NivelPrincipal
          secao={secao}
          aoAbrirMais={() => setMaisAberto(true)}
          aoEscolher={(item, ev) => {
            // tocar na seção em que já está só reabre as subabas, sem recarregar a tela
            if (item.href === secao?.href && item.subs) ev.preventDefault();
            setPrincipalEm(null);
          }}
        />
      )}

      <Sheet open={maisAberto} onOpenChange={setMaisAberto}>
        <SheetContent side="bottom" className="barra-inferior__folha rounded-t-2xl px-4 pt-5">
          <SheetTitle className="font-display text-base font-bold text-ink">Mais</SheetTitle>
          <SheetDescription className="sr-only">Outras seções do sistema</SheetDescription>
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {NO_MAIS.map((href) => {
              const item = itemDa(href);
              const Icone = item.icon;
              const ativo = secao?.href === href;
              return (
                <li key={href}>
                  <Link
                    to={href}
                    onClick={() => {
                      setPrincipalEm(null);
                      setMaisAberto(false);
                    }}
                    aria-current={ativo ? "page" : undefined}
                    className={cn(
                      "flex h-full flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center texto-mini font-semibold transition-colors",
                      ativo
                        ? "border-accent/40 bg-accent-soft text-accent-ink"
                        : "border-[var(--sup-borda)] bg-surface text-ink-2 active:bg-surface-sunk",
                    )}
                  >
                    <Icone className="size-5" aria-hidden />
                    {item.curto}
                  </Link>
                </li>
              );
            })}
          </ul>
        </SheetContent>
      </Sheet>
    </nav>
  );
}

function NivelPrincipal({
  secao,
  aoAbrirMais,
  aoEscolher,
}: {
  secao: Item | undefined;
  aoAbrirMais: () => void;
  aoEscolher: (item: Item, ev: React.MouseEvent) => void;
}) {
  const maisAtivo = !!secao && NO_MAIS.includes(secao.href);
  return (
    <LayoutGroup id="barra-inferior">
      <ul className="barra-inferior__principal">
        {PRINCIPAIS.map((href) => {
          const item = itemDa(href);
          const ativo = secao?.href === href;
          return (
            <li key={href}>
              <Link
                to={href}
                onClick={(ev) => aoEscolher(item, ev)}
                aria-label={item.name}
                aria-current={ativo ? "page" : undefined}
                className="barra-inferior__botao"
                data-ativo={ativo || undefined}
              >
                <IconeAtivo Icone={item.icon} ativo={ativo} />
                <span className="barra-inferior__rotulo">{item.curto}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={aoAbrirMais}
            aria-label="Mais seções"
            aria-haspopup="dialog"
            className="barra-inferior__botao"
            data-ativo={maisAtivo || undefined}
          >
            <IconeAtivo Icone={Ellipsis} ativo={maisAtivo} />
            <span className="barra-inferior__rotulo">
              {maisAtivo && secao ? secao.curto : "Mais"}
            </span>
          </button>
        </li>
      </ul>
    </LayoutGroup>
  );
}

function IconeAtivo({ Icone, ativo }: { Icone: Item["icon"]; ativo: boolean }) {
  return (
    <span className="barra-inferior__icone">
      {ativo ? (
        <motion.span
          layoutId="barra-inferior-cursor"
          className="barra-inferior__cursor"
          transition={MOLA}
          aria-hidden
        />
      ) : null}
      <Icone className="relative size-5" aria-hidden />
    </span>
  );
}

function NivelSubs({
  secao,
  subs,
  ativa,
  aoVoltar,
}: {
  secao: Item;
  subs: Sub[];
  ativa: Sub | undefined;
  aoVoltar: () => void;
}) {
  const rolagem = useRef<HTMLUListElement | null>(null);
  const [dica, setDica] = useState({ esq: false, dir: false });

  const medir = useCallback(() => {
    const el = rolagem.current;
    if (!el) return;
    const esq = el.scrollLeft > 4;
    const dir = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setDica((d) => (d.esq === esq && d.dir === dir ? d : { esq, dir }));
  }, []);

  // a aba ativa fica à vista (Financeiro e Produção têm 8 ou 9 abas)
  useLayoutEffect(() => {
    const el = rolagem.current?.querySelector<HTMLElement>("[aria-current='page']");
    el?.scrollIntoView?.({ inline: "center", block: "nearest" });
    medir();
  }, [ativa, medir]);

  useEffect(() => {
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [medir]);

  return (
    <div className="barra-inferior__subs">
      <BotaoSub
        rotulo="Voltar ao menu principal"
        classe="barra-inferior__voltar"
        aoClicar={aoVoltar}
      >
        <LayoutGrid className="size-5" aria-hidden />
      </BotaoSub>
      <div className="relative min-w-0 flex-1">
        <LayoutGroup id={`barra-subs-${secao.href}`}>
          <ul ref={rolagem} className="barra-inferior__rolagem" onScroll={medir}>
            {subs.map((s) => (
              <li key={s.aba}>
                <LinkSub secao={secao} sub={s} ativo={s === ativa} />
              </li>
            ))}
          </ul>
        </LayoutGroup>
        {dica.esq ? (
          <span className="barra-inferior__dica barra-inferior__dica--esq" aria-hidden>
            <ChevronLeft className="size-4" />
          </span>
        ) : null}
        {dica.dir ? (
          <span className="barra-inferior__dica barra-inferior__dica--dir" aria-hidden>
            <ChevronRight className="size-4" />
          </span>
        ) : null}
      </div>
    </div>
  );
}

function LinkSub({ secao, sub, ativo }: { secao: Item; sub: Sub; ativo: boolean }) {
  const { aberto, id, alvo, props } = usePressionar<HTMLAnchorElement>();
  const Icone = sub.icon;
  return (
    <>
      <Link
        {...props}
        to={secao.href}
        search={{ aba: sub.aba }}
        aria-label={sub.name}
        aria-current={ativo ? "page" : undefined}
        className="barra-inferior__sub"
        data-ativo={ativo || undefined}
      >
        {ativo ? (
          <motion.span
            layoutId="barra-inferior-sub-cursor"
            className="barra-inferior__sub-cursor"
            transition={MOLA}
            aria-hidden
          />
        ) : null}
        <Icone className="relative size-5 shrink-0" aria-hidden />
        {ativo ? <span className="barra-inferior__sub-nome">{sub.name}</span> : null}
      </Link>
      <Balao alvo={alvo} aberto={aberto} id={id}>
        {sub.name}
      </Balao>
    </>
  );
}

function BotaoSub({
  rotulo,
  classe,
  aoClicar,
  children,
}: {
  rotulo: string;
  classe: string;
  aoClicar: () => void;
  children: React.ReactNode;
}) {
  const { aberto, id, alvo, props } = usePressionar<HTMLButtonElement>();
  return (
    <>
      <button {...props} type="button" aria-label={rotulo} className={classe} onClick={aoClicar}>
        {children}
      </button>
      <Balao alvo={alvo} aberto={aberto} id={id}>
        {rotulo}
      </Balao>
    </>
  );
}
