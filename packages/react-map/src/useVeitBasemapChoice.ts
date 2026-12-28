import { BUILTIN_BASEMAPS, type BasemapDefinition } from '@veit/map';
import { useState } from 'react';

/** Gewählter Kartenhintergrund, auf dem Gerät unter `key` gemerkt; passt an `basemap` von `VeitMapControls`. */
export function useVeitBasemapChoice(key: string, basemaps: readonly BasemapDefinition[] = BUILTIN_BASEMAPS) {
  const [chosen, setChosen] = useState(() => localStorage.getItem(key));
  return {
    value: basemaps.find(({ id }) => id === chosen)?.id ?? basemaps[0]!.id,
    basemaps,
    onChange: (id: string) => {
      localStorage.setItem(key, id);
      setChosen(id);
    },
  };
}
