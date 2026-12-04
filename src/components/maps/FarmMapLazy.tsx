import { Suspense, lazy, useEffect, useState } from "react";

// Leaflet acessa `window` no import — carregar somente no cliente, fora do SSR.
const FarmMap = lazy(() => import("./FarmMap"));

export function FarmMapLazy({ activeFazendaId }: { activeFazendaId: string | null }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const fallback = (
    <div className="sup-esqueleto absolute inset-0 flex items-center justify-center rounded-none">
      <span className="texto-pequeno font-medium text-ink-3">Carregando mapa...</span>
    </div>
  );

  if (!mounted) return fallback;
  return (
    <Suspense fallback={fallback}>
      <FarmMap activeFazendaId={activeFazendaId} />
    </Suspense>
  );
}
