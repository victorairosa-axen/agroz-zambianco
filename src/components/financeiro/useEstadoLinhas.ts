import { useCallback, useEffect, useRef, useState } from "react";
import type { EstadoSalvar } from "@/visual";

/**
 * Estado de salvamento por linha ou célula (só visual): "salvando" enquanto a chamada existente
 * roda, "salvo" por um instante e "erro" até a próxima tentativa. A gravação continua sendo a
 * mesma função do useFinanceiro; aqui só se acompanha o resultado dela.
 */
export function useEstadoLinhas(msVolta = 1600) {
  const [estados, setEstados] = useState<Record<string, EstadoSalvar>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    const t = timers.current;
    return () => Object.values(t).forEach(clearTimeout);
  }, []);

  const marcar = useCallback(
    (chave: string, estado: EstadoSalvar) => {
      clearTimeout(timers.current[chave]);
      setEstados((s) => ({ ...s, [chave]: estado }));
      if (estado === "salvo")
        timers.current[chave] = setTimeout(
          () =>
            setEstados((s) => {
              const n = { ...s };
              delete n[chave];
              return n;
            }),
          msVolta,
        );
    },
    [msVolta],
  );

  /** Roda a ação da linha e marca o resultado; devolve se deu certo. */
  const salvar = useCallback(
    async (chave: string, acao: () => Promise<boolean>) => {
      marcar(chave, "salvando");
      const ok = await acao().catch(() => false);
      marcar(chave, ok ? "salvo" : "erro");
      return ok;
    },
    [marcar],
  );

  return { estados, salvar, marcar };
}
