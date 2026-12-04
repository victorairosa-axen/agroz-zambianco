import { useCallback, useState } from "react";

/** Estado recolhido lembrado no navegador (por chave). Falha de armazenamento não quebra a tela. */
export function useRecolhido(chave: string, padrao = false): [boolean, () => void] {
  const [recolhido, setRecolhido] = useState(() => {
    try {
      const v = window.localStorage.getItem(`zambianco.painel.${chave}`);
      return v === null ? padrao : v === "1";
    } catch {
      return padrao;
    }
  });
  const alternar = useCallback(() => {
    setRecolhido((r) => {
      try {
        window.localStorage.setItem(`zambianco.painel.${chave}`, r ? "0" : "1");
      } catch {
        /* sem armazenamento */
      }
      return !r;
    });
  }, [chave]);
  return [recolhido, alternar];
}
