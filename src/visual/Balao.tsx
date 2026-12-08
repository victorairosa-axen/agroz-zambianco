import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  ATRASO_PRESSAO,
  BALAO_DEPOIS_MS,
  PRESSAO_INICIAL,
  cliqueNavega,
  reduzirPressao,
  type EventoPressao,
} from "./pressao";

/**
 * Liga o "segurar para ver o nome" a um elemento: devolve as props para espalhar nele e se o
 * balão está aberto. O estado fica num ref para o clique logo depois do soltar ler o valor certo.
 */
export function usePressionar<T extends HTMLElement = HTMLElement>() {
  const estado = useRef(PRESSAO_INICIAL);
  const [, setVersao] = useState(0);
  const alvo = useRef<T | null>(null);
  const id = useId();

  const despachar = useCallback((ev: EventoPressao) => {
    const novo = reduzirPressao(estado.current, ev);
    if (novo === estado.current) return;
    estado.current = novo;
    setVersao((v) => v + 1);
  }, []);

  const { fase, balao, hover } = estado.current;

  // segurou o tempo todo: abre o balão
  useEffect(() => {
    if (fase !== "pressionando") return;
    const t = setTimeout(() => despachar({ tipo: "tempo" }), ATRASO_PRESSAO);
    return () => clearTimeout(t);
  }, [fase, despachar]);

  // soltou depois de segurar: o balão fica um pouco e some
  useEffect(() => {
    if (!balao || hover || fase !== "parado") return;
    const t = setTimeout(() => despachar({ tipo: "esconder" }), BALAO_DEPOIS_MS);
    return () => clearTimeout(t);
  }, [balao, hover, fase, despachar]);

  const props = {
    ref: alvo,
    "aria-describedby": balao ? id : undefined,
    onPointerDown: (ev: PointerEvent<T>) => {
      if (ev.button !== 0) return;
      despachar({ tipo: "apertar", x: ev.clientX, y: ev.clientY });
    },
    onPointerMove: (ev: PointerEvent<T>) =>
      despachar({ tipo: "mover", x: ev.clientX, y: ev.clientY }),
    onPointerUp: () => despachar({ tipo: "soltar" }),
    onPointerCancel: () => despachar({ tipo: "cancelar" }),
    onPointerEnter: (ev: PointerEvent<T>) => {
      if (ev.pointerType === "mouse") despachar({ tipo: "entrar" });
    },
    onPointerLeave: (ev: PointerEvent<T>) => {
      if (ev.pointerType === "mouse") despachar({ tipo: "sair" });
      else if (estado.current.fase === "pressionando") despachar({ tipo: "cancelar" });
    },
    onFocus: (ev: FocusEvent<T>) => {
      if (ev.currentTarget.matches(":focus-visible")) despachar({ tipo: "entrar" });
    },
    onBlur: () => despachar({ tipo: "sair" }),
    onClickCapture: (ev: MouseEvent<T>) => {
      if (!cliqueNavega(estado.current)) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      despachar({ tipo: "clique" });
    },
    // sem o menu do sistema (copiar link, pré-visualizar) ao segurar o dedo
    onContextMenu: (ev: MouseEvent<T>) => ev.preventDefault(),
  };

  return { aberto: balao, id, alvo, props };
}

/** Balão escuro acima do alvo, fora de qualquer rolagem (portal no body), sem sair da tela. */
export function Balao({
  alvo,
  aberto,
  id,
  children,
}: {
  alvo: RefObject<HTMLElement | null>;
  aberto: boolean;
  id: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    if (!aberto || !alvo.current) {
      setPos(null);
      return;
    }
    const r = alvo.current.getBoundingClientRect();
    setPos({ x: r.left + r.width / 2, y: r.top });
  }, [aberto, alvo]);

  // encosta o balão dentro da tela e mantém a seta apontando para o alvo
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !pos) return;
    const meia = el.offsetWidth / 2;
    const margem = 8;
    const x = Math.min(Math.max(pos.x, margem + meia), window.innerWidth - margem - meia);
    el.style.left = `${x}px`;
    el.style.setProperty("--seta", `${pos.x - x}px`);
  }, [pos]);

  if (!aberto || !pos || typeof document === "undefined") return null;
  return createPortal(
    <div ref={ref} id={id} role="tooltip" className="balao" style={{ left: pos.x, top: pos.y }}>
      {children}
    </div>,
    document.body,
  );
}
