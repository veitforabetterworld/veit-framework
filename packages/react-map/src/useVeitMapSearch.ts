import { createOsmPlaceSearch, navigateMapToSearchTarget, type VeitPlaceSearch, type VeitSearchTarget } from '@veit/map/search';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useVeitMapOptional } from './MapContext.js';
import {
  VEIT_MAP_SEARCH_DEBOUNCE_MS,
  VEIT_MAP_SEARCH_MIN_QUERY,
  veitMergeSearchHits,
  veitPlaceSearchHit,
  veitSearchDisplayOrder,
  type VeitMapSearchHit,
} from './veitMapSearchLogic.js';

export type UseVeitMapSearchOptions<T = unknown> = {
  /**
   * Ortssuche aus `@veit/map/search` (`createPlaceSearch([...])` mit eigenem Anbieter, z. B. Pegel). Standard:
   * OpenStreetMap (Photon, sonst Nominatim). `null`: keine Ortssuche, nur `local`.
   */
  search?: VeitPlaceSearch<T> | null;
  /** Eigene Objekte des Hosts (synchron, z. B. `veitLocalSearch(elements, q, …)`); stehen vor den Orten. */
  local?: (query: string) => readonly VeitMapSearchHit<T>[];
  /** Sprache der Ortssuche (`de`, `en`). */
  lang?: string;
  /** Name für unbenannte Orte. */
  unnamed?: string;
  /** Karte für Nähe und Ausschnitt; Standard: die umgebende `<VeitMap>`. */
  map?: MapLibreMap | null;
};

export type VeitMapSearchState<T = unknown> = {
  query: string;
  setQuery: (query: string) => void;
  /** Treffer in Anzeigereihenfolge (gruppiert, eigene Objekte zuerst). */
  hits: VeitMapSearchHit<T>[];
  loading: boolean;
  /** Die Ortssuche ist fehlgeschlagen (Text: `texts.error`). */
  failed: boolean;
  reset: () => void;
};

/**
 * Zustand der Kartensuche: Eingabe, verzögerte Ortssuche mit Abbruch, eigene Objekte, Ladezustand. Kartenmitte
 * und Ausschnitt gehen als Vorzug an die Anbieter. Quelle: Plenivo `useMapFloatingSearch`.
 */
export function useVeitMapSearch<T = unknown>(options: UseVeitMapSearchOptions<T> = {}): VeitMapSearchState<T> {
  const { search, local, lang, unnamed = '' } = options;
  const ctx = useVeitMapOptional();
  const map = options.map ?? ctx?.map ?? null;
  const mapRef = useRef(map);
  mapRef.current = map;

  const osm = useMemo(() => (search === undefined ? (createOsmPlaceSearch({ lang }) as VeitPlaceSearch<T>) : null), [search, lang]);
  const runSearch = search === undefined ? osm : search;

  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<VeitMapSearchHit<T>[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < VEIT_MAP_SEARCH_MIN_QUERY || runSearch == null) {
      setPlaces((prev) => (prev.length === 0 ? prev : []));
      setLoading(false);
      setFailed(false);
      return;
    }
    const id = ++requestId.current;
    const ac = new AbortController();
    setLoading(true);
    setFailed(false);
    const timer = setTimeout(() => {
      const m = mapRef.current;
      const center = m?.getCenter();
      const b = m?.getBounds();
      runSearch(q, {
        signal: ac.signal,
        lang,
        near: center ? { lat: center.lat, lng: center.lng } : null,
        bounds: b ? { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() } : null,
      })
        .then((results) => {
          if (id !== requestId.current || ac.signal.aborted) return;
          setPlaces(results.map((r) => veitPlaceSearchHit(r, unnamed)));
          setFailed(false);
        })
        .catch(() => {
          if (id !== requestId.current || ac.signal.aborted) return;
          setPlaces([]);
          setFailed(true);
        })
        .finally(() => {
          if (id === requestId.current && !ac.signal.aborted) setLoading(false);
        });
    }, VEIT_MAP_SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [query, runSearch, lang, unnamed]);

  const localHits = useMemo(() => (local && query.trim().length >= VEIT_MAP_SEARCH_MIN_QUERY ? local(query) : []), [local, query]);
  const hits = useMemo(() => veitSearchDisplayOrder(veitMergeSearchHits(localHits, places)), [localHits, places]);

  const reset = useCallback(() => {
    requestId.current += 1;
    setQuery('');
    setPlaces((prev) => (prev.length === 0 ? prev : []));
    setLoading(false);
    setFailed(false);
  }, []);

  return { query, setQuery, hits, loading, failed, reset };
}

/**
 * Karte zu einem Suchziel bewegen. In `<VeitMap>` über `frame` (beachtet Dock-Rand und Neigung), sonst mit
 * `navigateMapToSearchTarget` aus `@veit/map/search`.
 */
export function useVeitSearchNavigate(mapProp?: MapLibreMap | null): (target: VeitSearchTarget) => void {
  const ctx = useVeitMapOptional();
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const mapRef = useRef(mapProp);
  mapRef.current = mapProp;
  return useCallback((target: VeitSearchTarget) => {
    const c = ctxRef.current;
    const explicit = mapRef.current;
    if (c && (explicit == null || explicit === c.map)) {
      if (target.type === 'point') c.frame([[target.lng, target.lat]]);
      else c.frame([
        [target.west, target.south],
        [target.east, target.north],
      ]);
      return;
    }
    const m = explicit ?? c?.map;
    if (m) navigateMapToSearchTarget(m, target);
  }, []);
}
