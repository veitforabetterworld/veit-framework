import type { BasemapDefinition } from '@veit/map';
import { VeitStageButton, VeitStageGroup } from '@veit/react-controls';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { useVeitPopupHistory } from '@veit/react-dialog';

import { BasemapSwitcher } from './BasemapSwitcher.js';
import { CompassIcon, LayersIcon, LocateIcon, MinusIcon, PlusIcon } from './VeitMapIcons.js';
import { VEIT_LOCATE_MIN_ZOOM, requestVeitGeolocation, type VeitGeoPosition } from './veitGeolocationLogic.js';
import type { VeitMapTexts } from './veitMapTexts.js';

export type VeitMapControlsProps = {
  map: MapLibreMap | null;
  locate: boolean;
  /** Nach „Mein Standort“; `position` mit Genauigkeit und Richtung. */
  onLocated?: (lngLat: [lng: number, lat: number], position: VeitGeoPosition) => void;
  basemaps: readonly BasemapDefinition[];
  basemap: string;
  onBasemapChange?: (id: string) => void;
  texts: VeitMapTexts;
};

/** Eingebaute Kartenknöpfe als Glas-Overlays von `VeitStage` (statt der MapLibre-Steuerelemente). */
export function VeitMapControls({ map, locate, onLocated, basemaps, basemap, onBasemapChange, texts }: VeitMapControlsProps) {
  const [bearing, setBearing] = useState(0);
  const [basemapOpen, setBasemapOpen] = useState(false);
  const basemapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (map == null) return;
    const sync = () => setBearing(map.getBearing());
    sync();
    map.on('rotate', sync);
    return () => {
      map.off('rotate', sync);
    };
  }, [map]);

  useVeitPopupHistory(basemapOpen, () => setBasemapOpen(false));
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

  const [locating, setLocating] = useState(false);
  // Standort über `requestVeitGeolocation` (erst schnell, dann genau); Hosts brauchen kein eigenes `navigator.geolocation`.
  const locateMe = async () => {
    if (map == null || locating) return;
    setLocating(true);
    try {
      const pos = await requestVeitGeolocation('interactive');
      if (pos == null) return;
      const lngLat: [number, number] = [pos.lng, pos.lat];
      map.flyTo({ center: lngLat, zoom: Math.max(map.getZoom(), VEIT_LOCATE_MIN_ZOOM) });
      onLocated?.(lngLat, pos);
    } finally {
      setLocating(false);
    }
  };

  const showBasemap = onBasemapChange != null && basemaps.length > 1;

  return (
    <div role="group" aria-label={texts.controls} className="flex flex-col items-end gap-2">
      {/* Überall gleich: Zoom und Kompass, nicht abschaltbar. */}
      <VeitStageGroup ariaLabel={texts.controls}>
        <VeitStageButton label={texts.zoomIn} icon={<PlusIcon />} onClick={() => map?.zoomIn()} />
        <VeitStageButton label={texts.zoomOut} icon={<MinusIcon />} onClick={() => map?.zoomOut()} />
        <VeitStageButton
          label={texts.north}
          icon={<CompassIcon bearing={bearing} />}
          onClick={() => map?.easeTo({ bearing: 0, pitch: 0 })}
        />
      </VeitStageGroup>
      {locate ? (
        <VeitStageButton
          label={texts.locate}
          icon={<LocateIcon />}
          aria-busy={locating}
          pressed={locating}
          onClick={() => void locateMe()}
        />
      ) : null}
      {showBasemap ? (
        <div ref={basemapRef} className="relative">
          <VeitStageButton
            label={texts.basemap}
            icon={<LayersIcon />}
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
