import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Polygon, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import useSWR from "swr";
import { motion } from "motion/react";
import { EXPO } from "@/visual/movimento";
import { apiFetch } from "@/lib/api";
import { Talhao } from "@/types";
import { formatHectares } from "@/lib/utils";

interface FarmMapProps {
  activeFazendaId: string | null;
}

function MapUpdater({ area }: { area: number[][] | null }) {
  const map = useMap();
  useEffect(() => {
    if (area && area.length > 0) {
      map.fitBounds(area as [[number, number]], { padding: [20, 20] });
    }
  }, [area, map]);
  return null;
}

export default function FarmMap({ activeFazendaId }: FarmMapProps) {
  const { data: talhoes, isLoading } = useSWR<Talhao[]>(
    activeFazendaId ? `/talhoes?fazenda_id=${activeFazendaId}` : null,
    apiFetch,
  );

  const bounds = useMemo(() => {
    if (!talhoes || talhoes.length === 0) return null;

    const allPoints: number[][] = [];
    talhoes.forEach((t) => {
      if (t.coordenadas && t.coordenadas.coordinates) {
        const coords = t.coordenadas.coordinates[0]; // assuming simple Polygon
        if (Array.isArray(coords)) {
          coords.forEach((coord: number[]) => {
            if (Array.isArray(coord) && coord.length >= 2) {
              // GeoJSON is [lng, lat], Leaflet is [lat, lng]
              allPoints.push([coord[1]!, coord[0]!]);
            }
          });
        }
      }
    });

    return allPoints.length > 0 ? allPoints : null;
  }, [talhoes]);

  if (!activeFazendaId) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-surface-sunk">
        <p className="texto-pequeno font-medium text-ink-3">Selecione uma fazenda</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="sup-esqueleto absolute inset-0 flex items-center justify-center rounded-none">
        <span className="texto-pequeno font-medium text-ink-3">Carregando mapa...</span>
      </div>
    );
  }

  return (
    // Só opacidade: transform no contêiner atrapalha o cálculo de posição do Leaflet.
    <motion.div
      className="absolute inset-0 z-0"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={EXPO}
    >
      <MapContainer
        center={
          bounds && bounds.length > 0 ? (bounds[0] as [number, number]) : [-23.5505, -46.6333]
        }
        zoom={13}
        style={{ height: "100%", width: "100%" }}
        zoomControl={false}
        attributionControl={false}
      >
        <TileLayer
          url="https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}"
          subdomains={["mt0", "mt1", "mt2", "mt3"]}
          maxZoom={20}
          attribution="Google Satellite"
        />

        {bounds && <MapUpdater area={bounds} />}

        {talhoes?.map((t) => {
          if (!t.coordenadas || !t.coordenadas.coordinates) return null;

          const coords = t.coordenadas.coordinates[0];
          if (!Array.isArray(coords)) return null;

          const leafletCoords = coords.map((c: number[]) => [c[1]!, c[0]!] as [number, number]);

          return (
            <Polygon
              key={t.id}
              positions={leafletCoords}
              pathOptions={{
                color: "#C07B2A",
                fillColor: "#C07B2A",
                fillOpacity: 0.1,
                weight: 2,
              }}
            >
              <Popup className="agro-popup">
                <div className="font-sans text-sm p-1">
                  <h4 className="font-semibold text-foreground mb-1 uppercase tracking-wide">
                    {t.nome}
                  </h4>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-muted-foreground">Área:</span>
                    <span className="font-mono font-medium text-foreground bg-muted px-2 py-0.5 rounded">
                      {formatHectares(t.area_hectares)}
                    </span>
                  </div>
                </div>
              </Popup>
            </Polygon>
          );
        })}
      </MapContainer>
    </motion.div>
  );
}
