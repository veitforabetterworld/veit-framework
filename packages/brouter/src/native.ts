/** `@veit/brouter/native`: derselbe Router in der Android-App, als natives Modul (`android/`). */
import { requireOptionalNativeModule } from 'expo';
import { parseRoute, RouteError, type OfflineRoute } from './result.js';
import { ROUTE_PROFILES, ROUTER_MEMORY_MB, type RouteJob } from './router.js';

type Engine = { route(profile: string, lngLats: number[], segments: Record<string, string>, memoryMb: number): Promise<string> };

/** `fileUri` liefert zu einer Datei aus `segments` ihre Adresse auf dem Gerät (`file://…`). */
export function createNativeRouter(fileUri: (file: string) => string): { route(job: RouteJob): Promise<OfflineRoute> } {
  const engine = requireOptionalNativeModule<Engine>('VeitBrouter');
  return {
    async route({ points, mode, segments }) {
      if (!engine) throw new RouteError('failed', 'no native router on this platform');
      const files = Object.fromEntries(Object.entries(segments).map(([name, file]) => [name, fileUri(file)]));
      return parseRoute(await engine.route(ROUTE_PROFILES[mode], points.flatMap(([lng, lat]) => [lng, lat]), files, ROUTER_MEMORY_MB));
    },
  };
}
