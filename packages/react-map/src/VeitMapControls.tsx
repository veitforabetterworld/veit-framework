import type { BasemapDefinition } from '@veit/map';
import { VeitStageButton, VeitStageGroup } from '@veit/react-controls';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { BasemapSwitcher } from './BasemapSwitcher.js';
import type { VeitMapTexts } from './veitMapTexts.js';

export type VeitMapControlsProps = {
  map: MapLibreMap | null;
  navigation: 'compass' | 'zoom-only' | false;
  locate: boolean;
  onLocated?: (lngLat: [lng: number, lat: number]) => void;
  basemaps: readonly BasemapDefinition[];
  basemap: string;
  onBasemapChange?: (id: string) => void;
  texts: VeitMapTexts;
};

// Kleine Strich-Icons (wie lucide, 24er Raster), damit react-map keine Icon-Bibliothek braucht.
function Icon({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4 motion-safe:transition-transform"
      style={style}
      aria-hidden
    >
      {children}
    </svg>
  );
}
const Plus = () => <Icon><path d="M5 12h14M12 5v14" /></Icon>;
const Minus = () => <Icon><path d="M5 12h14" /></Icon>;
const Compass = ({ bearing }: { bearing: number }) => (
  <Icon style={{ transform: `rotate(${-bearing}deg)` }}>
    <path d="M12 3 8 12h8z" fill="currentColor" />
    <path d="M12 21 8 12h8z" opacity={0.45} />
  </Icon>
);
const Locate = () => (
  <Icon>
    <circle cx="12" cy="12" r="7" />
    <circle cx="12" cy="12" r="3" fill="currentColor" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
  </Icon>
);
const Layers = () => (
  <Icon>
    <path d="m12 3 9 5-9 5-9-5z" />
    <path d="m3 13 9 5 9-5" />
  </Icon>
);

/** Eingebaute Kartenknöpfe als Glas-Overlays von `VeitStage` (statt der MapLibre-Steuerelemente). */
export function VeitMapControls({ map, navigation, locate, onLocated, basemaps, basemap, onBasemapChange, texts }: VeitMapControlsProps) {
  const [bearing, setBearing] = useState(0);
  const [basemapOpen, setBasemapOpen] = useState(false);
  const basemapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (map == null || navigation !== 'compass') return;
    const sync = () => setBearing(map.getBearing());
    sync();
    map.on('rotate', sync);
    return () => {
      map.off('rotate', sync);
    };
  }, [map, navigation]);

  useEffect(() => {
    if (!basemapOpen) return;
    const onDown = (e: Event) => {
      if (!basemapRef.current?.contains(e.target as Node)) setBasemapOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBasemapOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [basemapOpen]);

  const locateMe = () => {
    if (map == null || typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lngLat: [number, number] = [pos.coords.longitude, pos.coords.latitude];
        map.flyTo({ center: lngLat, zoom: Math.max(map.getZoom(), 14) });
        onLocated?.(lngLat);
      },
      () => undefined,
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  };

  const showBasemap = onBasemapChange != null && basemaps.length > 1;
  if (!navigation && !locate && !showBasemap) return null;

  return (
    <div role="group" aria-label={texts.controls} className="flex flex-col items-end gap-2">
      {navigation ? (
        <VeitStageGroup ariaLabel={texts.controls}>
          <VeitStageButton label={texts.zoomIn} icon={<Plus />} onClick={() => map?.zoomIn()} />
          <VeitStageButton label={texts.zoomOut} icon={<Minus />} onClick={() => map?.zoomOut()} />
          {navigation === 'compass' ? (
            <VeitStageButton
              label={texts.north}
              icon={<Compass bearing={bearing} />}
              onClick={() => map?.easeTo({ bearing: 0, pitch: 0 })}
            />
          ) : null}
        </VeitStageGroup>
      ) : null}
      {locate ? <VeitStageButton label={texts.locate} icon={<Locate />} onClick={locateMe} /> : null}
      {showBasemap ? (
        <div ref={basemapRef} className="relative">
          <VeitStageButton
            label={texts.basemap}
            icon={<Layers />}
            aria-expanded={basemapOpen}
            pressed={basemapOpen}
            onClick={() => setBasemapOpen((v) => !v)}
          />
          {basemapOpen ? (
            <div className="absolute end-0 top-full z-10 mt-2 w-max rounded-xl border border-glass-border bg-glass p-2 text-glass-foreground shadow-glass backdrop-blur-glass">
              <BasemapSwitcher
                basemaps={basemaps}
                value={basemap}
                label={texts.basemap}
                center={map ? (map.getCenter().toArray() as [number, number]) : undefined}
                onChange={(id) => {
                  onBasemapChange?.(id);
                  setBasemapOpen(false);
                }}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
