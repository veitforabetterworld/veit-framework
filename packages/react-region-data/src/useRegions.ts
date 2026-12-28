import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  buildRegionTree,
  regionContains,
  regionBytes,
  regionOutdated,
  searchRegions,
  WORLD_REGION,
  type LngLat,
  type LocalRegion,
  type RegionListItem,
  type RegionStore,
} from '@veit/region-data';

/** Eine Region auf dem Gerät, für die Zeile in der Liste. */
export type DeviceRegion = {
  id: string;
  name: string;
  /** Größe auf dem Gerät, beim ersten Laden die des Downloads. */
  bytes: number;
  /** Laufender Download oder laufende Aktualisierung; `share` von 0 bis 1. */
  load: { share: number; wait: NonNullable<LocalRegion['load']>['wait'] } | null;
  /** Neuere Fassung auf dem Server. */
  update: RegionListItem | null;
};

/** Stand der Regionen auf dem Gerät; öffnet den Speicher beim ersten Mal. */
export function useVeitRegionSnapshot(store: RegionStore) {
  useEffect(() => void store.open().catch(() => undefined), [store]);
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

/** Was auf dem Gerät liegt, was es gibt und die Suche darin. */
export function useRegions(store: RegionStore, { locale, offline }: { locale: string; offline: boolean }) {
  const snapshot = useVeitRegionSnapshot(store);
  const { regions, files } = snapshot;
  const [list, setList] = useState<RegionListItem[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [text, setText] = useState('');
  const [place, setPlace] = useState<LngLat | null>(null);

  const reload = useCallback(async () => {
    try {
      setList(await store.list());
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, [store]);
  useEffect(() => {
    if (!offline) void reload();
    // `locale`: Die Namen kommen in der Sprache der Oberfläche.
  }, [reload, offline, locale]);

  const device = useMemo((): DeviceRegion[] => {
    const offered = new Map(list?.map((region) => [region.id, region]));
    return regions
      .map((region) => {
        const { id, name, ready, load } = region;
        const newest = offered.get(id);
        const size = load && regionBytes(snapshot, load);
        return {
          id,
          name: newest?.name ?? name,
          bytes: regionBytes(snapshot, (ready ?? load)!).total,
          load: load && size ? { share: size.total ? size.loaded / size.total : 0, wait: load.wait } : null,
          update: newest && !load && regionOutdated(region, newest.build) ? newest : null,
        };
      })
      // Die Weltübersicht gehört zu jeder Region dazu; zu sehen ist sie nur, solange sie lädt.
      .filter((region) => region.id !== WORLD_REGION || region.load)
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [snapshot, regions, list, locale]);

  const stateOf = useCallback((id: string) => {
    const region = regions.find((known) => known.id === id);
    return region ? (region.load ? 'loading' : 'ready') : 'missing';
  }, [regions]);
  const tree = useMemo(() => (list ? buildRegionTree(list, locale) : null), [list, locale]);
  const found = useMemo(() => (tree && text.trim() ? searchRegions(tree, text) : null), [tree, text]);
  const here = useMemo(() => (place && list ? (list.find((region) => region.build && regionContains(region, place)) ?? null) : null), [place, list]);

  return {
    device,
    /** Ob eine Region auf dem Gerät liegt, gerade lädt oder fehlt. */
    stateOf,
    updates: useMemo(() => device.flatMap((region) => region.update ?? []), [device]),
    usedBytes: Object.values(files).reduce((sum, { bytes, parts, chunkBytes }) => sum + Math.min(bytes, parts * chunkBytes), 0),
    tree,
    error,
    reload,
    text,
    setText,
    found,
    /** Region am eigenen Standort, sobald er mit `setPlace` bekannt ist. */
    place,
    setPlace,
    here,
    download: useCallback((items: readonly RegionListItem[]) => store.download(items, list ?? []), [store, list]),
  };
}

/** Ab diesem Zoom reicht die Weltübersicht nicht mehr. */
const REGION_ZOOM = 6;

/** Ob an dieser Stelle der Karte ohne Netz die Offlinekarte fehlt. */
export function useRegionMissing(store: RegionStore, offline: boolean, view: { center: LngLat; zoom: number } | null): boolean {
  const { opened, regions } = useVeitRegionSnapshot(store);
  const [lng, lat] = view?.center ?? [0, 0];
  const close = (view?.zoom ?? 0) >= REGION_ZOOM;
  return useMemo(
    () => offline && opened && close && !regions.some((region) => region.ready && regionContains(region, [lng, lat])),
    [offline, opened, regions, close, lng, lat],
  );
}
