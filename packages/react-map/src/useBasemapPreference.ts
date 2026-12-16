import { readBasemapPreference, storeBasemapPreference, type BasemapPreference } from '@veit/map';
import { useCallback, useRef, useState } from 'react';

/**
 * Hintergrund als State, im Browser gemerkt: `const [basemap, setBasemap] = useBasemapPreference({ key, ids, fallback })`
 * und dann `<VeitMap basemap={basemap} onBasemapChange={setBasemap} />`.
 */
export function useBasemapPreference<T extends string>(pref: BasemapPreference<T>): [T, (id: T) => void] {
  const [basemap, setBasemapState] = useState<T>(() => readBasemapPreference(pref));
  const prefRef = useRef(pref);
  prefRef.current = pref;
  const setBasemap = useCallback((id: T) => {
    setBasemapState(id);
    storeBasemapPreference(prefRef.current, id);
  }, []);
  return [basemap, setBasemap];
}
