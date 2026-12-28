import { parseRoute, type OfflineRoute } from './result.js';

/** Profile von BRouter hinter den drei Verkehrsmitteln. */
export const ROUTE_PROFILES = { car: 'car-vario', bike: 'trekking', foot: 'hiking-mountain' } as const;
export type RouteMode = keyof typeof ROUTE_PROFILES;
export type RoutePoint = readonly [lng: number, lat: number];

/** Offene Datei; gelesen wird synchron und nur der gebrauchte Ausschnitt. */
export type RouterFile = { size: number; read(target: Int8Array, position: number): number; close?(): void };

/** Öffnet `profiles/car-vario.brf` oder `segments/E5_N45.rd5`; `null`, wenn es die Datei nicht gibt. */
export type OpenRouterFile = (path: string) => RouterFile | null;

type Engine = {
  init(open: OpenRouterFile): void;
  route(profile: string, lngLats: Float64Array, memoryMb: number): string;
};

export type RouterRuntime = { load(source: string | BufferSource, options?: object): Promise<{ exports: Engine }> };

export type OfflineRouter = {
  /** Route über alle Punkte. Rechnet synchron, deshalb in einem Worker aufrufen. Fehler: `RouteError`. */
  route(points: readonly RoutePoint[], mode: RouteMode, open: OpenRouterFile): OfflineRoute;
};

/** Obergrenze für entpackte Kartendaten; reicht für Strecken quer durch Deutschland auf dem Handy. */
export const ROUTER_MEMORY_MB = 128;

export async function createOfflineRouter(options: {
  runtime: RouterRuntime;
  /** Adresse oder Inhalt von `router.wasm`. */
  wasm: string | BufferSource;
}): Promise<OfflineRouter> {
  const { exports: engine } = await options.runtime.load(options.wasm);
  // Die Engine fragt dieselbe Datei mehrfach ab (Größe, Vorhandensein, Lesen).
  const opened = new Map<string, RouterFile | null>();
  let openFile: OpenRouterFile = () => null;
  engine.init((path) => {
    let file = opened.get(path);
    if (file === undefined) opened.set(path, (file = openFile(path)));
    return file;
  });
  return {
    route(points, mode, open) {
      openFile = open;
      try {
        return parseRoute(engine.route(ROUTE_PROFILES[mode], Float64Array.from(points.flat()), ROUTER_MEMORY_MB));
      } finally {
        for (const file of opened.values()) file?.close?.();
        opened.clear();
      }
    },
  };
}

/** Auftrag an einen Worker: `segments` ordnet `E5_N45.rd5` der Datei zu, die gerade gilt. */
export type RouteJob = { points: readonly RoutePoint[]; mode: RouteMode; segments: Record<string, string> };
/** Kachel und Datei zu Namen wie `E5_N45-20261226.rd5`. */
export const segmentsOf = (files: readonly string[]): Record<string, string> =>
  Object.fromEntries(files.map((file) => [file.replace(/-[^-_]*\.rd5$/, '.rd5'), file]));
