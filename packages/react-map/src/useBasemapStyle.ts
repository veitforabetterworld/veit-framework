import { blankBasemapStyle, loadBasemapStyle, type BasemapDefinition, type MapTheme } from '@veit/map';
import type { StyleSpecification } from 'maplibre-gl';
import { useEffect, useState } from 'react';

const RETRY_MS = 15_000;

/** Stil des Hintergrunds. Bis der nächste geladen ist, bleibt der vorige; ohne Netz eine leere Fläche, bis es wieder geht. */
export function useBasemapStyle(basemap: BasemapDefinition, theme: MapTheme, locale: string, skip: boolean): StyleSpecification | null {
  const [style, setStyle] = useState<StyleSpecification | null>(null);
  useEffect(() => {
    if (skip) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => {
      clearTimeout(timer);
      loadBasemapStyle(basemap, theme, locale).then(
        (loaded) => alive && setStyle(loaded),
        () => {
          if (!alive) return;
          setStyle(blankBasemapStyle(theme));
          timer = setTimeout(load, RETRY_MS);
        },
      );
    };
    load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [basemap, theme, locale, skip]);
  return style;
}
