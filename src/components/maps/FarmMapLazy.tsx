import { Suspense, lazy, useEffect, useState } from "react";

// Leaflet acessa `window` no import — carregar somente no cliente, fora do SSR.
const FarmMap = lazy(() => import("./FarmMap"));

export function FarmMapLazy({ activeFazendaId }: { activeFazendaId: string | null }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const fallback = (
    <div className="absolute inset-0 flex items-center justify-center bg-muted/20">
      <span className="animate-pulse text-sm font-medium text-muted-foreground">
        Carregando mapa...
      </span>
    </div>
  );

  if (!mounted) return fallback;
  return (
    <Suspense fallback={fallback}>
      <FarmMap activeFazendaId={activeFazendaId} />
    </Suspense>
  );
}
