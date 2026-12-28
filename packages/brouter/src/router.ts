import { parseRoute, type OfflineRoute } from './result.js';

/** Profile von BRouter hinter den drei Verkehrsmitteln. */
export const ROUTE_PROFILES = { car: 'car-vario', bike: 'trekking', foot: 'hiking-mountain' } as const;
export type RouteMode = keyof typeof ROUTE_PROFILES;

/** Offene Datei; gelesen wird synchron und nur der gebrauchte Ausschnitt. */
export type RouterFile = { size: number; read(target: Int8Array, position: number): number };

/** Öffnet `profiles/car-vario.brf` oder `segments/E5_N45.rd5`; `null`, wenn es die Datei nicht gibt. */
export type OpenRouterFile = (path: string) => RouterFile | null;

type Engine = {
  init(open: OpenRouterFile): void;
  route(profile: string, lngLats: Float64Array, memoryMb: number): string;
};

export type RouterRuntime = { load(source: string | BufferSource, options?: object): Promise<{ exports: Engine }> };

export type OfflineRouter = {
  /** Route über alle Punkte (`[lng, lat]`). Rechnet synchron, deshalb in einem Worker aufrufen. Fehler: `RouteError`. */
  route(points: readonly (readonly [number, number])[], mode: RouteMode): OfflineRoute;
};

/** Obergrenze für entpackte Kartendaten; reicht für Strecken quer durch Deutschland auf dem Handy. */
const MEMORY_MB = 128;

export async function createOfflineRouter(options: {
  runtime: RouterRuntime;
  /** Adresse oder Inhalt von `router.wasm`. */
  wasm: string | BufferSource;
  open: OpenRouterFile;
}): Promise<OfflineRouter> {
  const { exports: engine } = await options.runtime.load(options.wasm);
  // Die Engine fragt dieselbe Datei mehrfach ab (Größe, Vorhandensein, Lesen).
  const opened = new Map<string, RouterFile>();
  engine.init((path) => {
    const known = opened.get(path);
    if (known) return known;
    const file = options.open(path);
    if (file) opened.set(path, file);
    return file;
  });
  return {
    route: (points, mode) => parseRoute(engine.route(ROUTE_PROFILES[mode], Float64Array.from(points.flat()), MEMORY_MB)),
  };
}
