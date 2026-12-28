import type { RouteJob } from '@veit/brouter';
import { fileKind } from './regions.js';
import { readyFiles, type RegionStore } from './regionStore.js';
import { createRegionServices, type MapServices, type OfflineRoute, type RegionSource } from './services.js';
import { segmentsOf } from '@veit/brouter';

/** Services over the regions on this device. `route` is the engine of the platform. */
export function deviceRegions(store: RegionStore, route: (job: RouteJob) => Promise<OfflineRoute>): MapServices {
  return createRegionServices({
    regions: async () => {
      await store.open();
      return store.get().regions.map(({ area, ready }): RegionSource => {
        const source = (kind: 'pmtiles' | 'places') => {
          const file = ready?.files.find((one) => fileKind(one.file) === kind)?.file;
          return file ? { file, read: store.read(file) } : undefined;
        };
        return { area, map: source('pmtiles'), places: source('places') };
      });
    },
    router: async (points, mode) => {
      await store.open();
      return route({ points, mode, segments: segmentsOf(readyFiles(store.get(), 'rd5')) });
    },
  });
}
