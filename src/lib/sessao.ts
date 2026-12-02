/** Sessão do usuário no navegador (Supabase Auth). */

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type EstadoSessao =
  { estado: "verificando" } | { estado: "sem" } | { estado: "com"; sessao: Session };

/** Acompanha a sessão. Sem sessão, manda para /login guardando a página atual. */
export function useSessaoObrigatoria(ativo: boolean): EstadoSessao {
  const [s, setS] = useState<EstadoSessao>({ estado: "verificando" });

  useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    const aplicar = (sessao: Session | null) => {
      if (!vivo) return;
      if (sessao) {
        setS({ estado: "com", sessao });
        return;
      }
      setS({ estado: "sem" });
      const volta = window.location.pathname + window.location.search;
      window.location.assign(`/login?volta=${encodeURIComponent(volta)}`);
    };
    supabase.auth
      .getSession()
      .then(({ data }) => aplicar(data.session))
      .catch(() => aplicar(null));
    const { data } = supabase.auth.onAuthStateChange((_evento, sessao) => aplicar(sessao));
    return () => {
      vivo = false;
      data.subscription.unsubscribe();
    };
  }, [ativo]);

  return s;
}

export async function sair() {
  await supabase.auth.signOut().catch(() => undefined);
  window.location.assign("/login");
}
