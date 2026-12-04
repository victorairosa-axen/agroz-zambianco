import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { BotaoAcao as Button } from "./BotaoAcao";
import { proximoEstadoSalvar, type EstadoSalvar } from "./logica";

/**
 * Botão Salvar com três estados animados: salvar → salvando (girando) → salvo (check desenhado),
 * volta sozinho ao normal. Falha mostra "Tentar de novo". Cliques durante o salvamento são ignorados.
 * Com `type="submit"`, o Enter do formulário também salva (o navegador "clica" no botão de envio)
 * e a validação nativa do formulário roda antes.
 */
export function BotaoSalvar({
  aoSalvar,
  children = "Salvar",
  variante = "primary",
  tamanho,
  type = "button",
  disabled,
  className,
  msVolta = 1600,
}: {
  aoSalvar: () => Promise<unknown> | unknown;
  children?: ReactNode | undefined;
  variante?: "primary" | "secondary" | undefined;
  tamanho?: "sm" | "md" | undefined;
  type?: "button" | "submit" | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  msVolta?: number | undefined;
}) {
  const [estado, setEstado] = useState<EstadoSalvar>("ocioso");
  const vivo = useRef(true);
  // Liga de novo ao montar: o StrictMode (vite dev) desmonta e remonta o efeito uma vez.
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
  useEffect(() => {
    if (estado !== "salvo" && estado !== "erro") return;
    const t = setTimeout(() => {
      if (vivo.current) setEstado((e) => proximoEstadoSalvar(e, "tempo"));
    }, msVolta);
    return () => clearTimeout(t);
  }, [estado, msVolta]);

  async function clicar() {
    if (estado === "salvando") return;
    setEstado((e) => proximoEstadoSalvar(e, "clicar"));
    try {
      await aoSalvar();
      if (vivo.current) setEstado((e) => proximoEstadoSalvar(e, "ok"));
    } catch {
      if (vivo.current) setEstado((e) => proximoEstadoSalvar(e, "falha"));
    }
  }

  return (
    <Button
      type={type}
      variante={variante}
      tamanho={tamanho}
      estado={estado}
      disabled={disabled}
      className={className}
      onClick={(e: MouseEvent<HTMLButtonElement>) => {
        if (type === "submit") {
          e.preventDefault();
          const form = e.currentTarget.form;
          if (form && !form.reportValidity()) return;
        }
        void clicar();
      }}
    >
      {children}
    </Button>
  );
}
