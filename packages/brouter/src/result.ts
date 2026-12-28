/** Antwort von BRouter (GeoJSON) in Route, Abbiegehinweise und Straßenabschnitte übersetzen. */

export type RouteTurnKind =
  | 'straight'
  | 'left'
  | 'slight_left'
  | 'sharp_left'
  | 'right'
  | 'slight_right'
  | 'sharp_right'
  | 'keep_left'
  | 'keep_right'
  | 'u_turn'
  | 'roundabout'
  | 'exit_left'
  | 'exit_right'
  | 'beeline';

export type RouteTurn = {
  kind: RouteTurnKind;
  /** Index in `coordinates`. */
  index: number;
  /** Strecke bis zum nächsten Hinweis. */
  distanceMeters: number;
  /** Nur Kreisverkehr: gezählte Ausfahrt. */
  exit?: number;
};

/** Abschnitt gleicher Straße mit den OSM-Merkmalen, z. B. `{ highway: 'primary', maxspeed: '70' }`. */
export type RouteWay = { distanceMeters: number; tags: Record<string, string> };

export type OfflineRoute = {
  /** `[lng, lat]` oder `[lng, lat, Höhe]`. */
  coordinates: [number, number, number?][];
  distanceMeters: number;
  durationSeconds: number;
  ascentMeters: number;
  /** Sekunden seit Start je Koordinate. */
  times: number[];
  turns: RouteTurn[];
  ways: RouteWay[];
};

export type RouteErrorCode = 'region_missing' | 'point_off_road' | 'no_route' | 'too_complex' | 'data_outdated' | 'busy' | 'failed';

export class RouteError extends Error {
  readonly code: RouteErrorCode;
  /** Bei `region_missing`: Name der fehlenden Datei, z. B. `E5_N45.rd5`. */
  readonly segment?: string;
  constructor(code: RouteErrorCode, detail: string, segment?: string) {
    super(`${code}: ${detail}`);
    this.name = 'RouteError';
    this.code = code;
    this.segment = segment;
  }
}

/** Fehler, wie er aus einem Worker oder vom Server kommt. */
export type RouteErrorParts = { code: RouteErrorCode; detail: string; segment?: string };
export const errorParts = (error: unknown): RouteErrorParts =>
  error instanceof RouteError ? { code: error.code, detail: error.message, segment: error.segment } : { code: 'failed', detail: String(error) };

/** Nummern aus `btools.router.VoiceHint`. */
const TURN_KINDS: Record<number, RouteTurnKind> = {
  1: 'straight',
  2: 'left',
  3: 'slight_left',
  4: 'sharp_left',
  5: 'right',
  6: 'slight_right',
  7: 'sharp_right',
  8: 'keep_left',
  9: 'keep_right',
  10: 'u_turn',
  11: 'u_turn',
  13: 'roundabout',
  14: 'roundabout',
  15: 'u_turn',
  16: 'beeline',
  17: 'exit_left',
  18: 'exit_right',
};

export function parseRouteError(text: string): RouteError {
  const missing = /datafile (\S+) not found/.exec(text);
  if (missing) return new RouteError('region_missing', text, missing[1]);
  if (/position not mapped/.test(text)) return new RouteError('point_off_road', text);
  if (/island detected|no track found/.test(text)) return new RouteError('no_route', text);
  if (/memory limit|watchdog/.test(text)) return new RouteError('too_complex', text);
  if (/version mismatch|checksum|too short/.test(text)) return new RouteError('data_outdated', text);
  return new RouteError('failed', text);
}

type BrouterGeoJson = {
  features: {
    properties: {
      'track-length': string;
      'filtered ascend': string;
      'total-time': string;
      voicehints?: [number, number, number, number, number, string?][];
      messages?: string[][];
      times?: number[];
    };
    geometry: { coordinates: [number, number, number?][] };
  }[];
};

function parseTags(text: string): Record<string, string> {
  const tags: Record<string, string> = {};
  for (const part of text.split(' ')) {
    const at = part.indexOf('=');
    if (at > 0) tags[part.slice(0, at)] = part.slice(at + 1);
  }
  return tags;
}

export function parseRoute(text: string): OfflineRoute {
  if (text.startsWith('ERR ')) throw parseRouteError(text.slice(4));
  const feature = (JSON.parse(text) as BrouterGeoJson).features[0]!;
  const p = feature.properties;
  const [header = [], ...rows] = p.messages ?? [];
  const distanceAt = header.indexOf('Distance');
  const tagsAt = header.indexOf('WayTags');
  return {
    coordinates: feature.geometry.coordinates,
    distanceMeters: Number(p['track-length']),
    durationSeconds: Number(p['total-time']),
    ascentMeters: Number(p['filtered ascend']),
    times: p.times ?? [],
    turns: (p.voicehints ?? []).flatMap(([index, command, exit, distanceMeters]) => {
      const kind = TURN_KINDS[command];
      if (!kind) return [];
      return [{ kind, index, distanceMeters, ...(kind === 'roundabout' ? { exit: Math.abs(exit) } : {}) }];
    }),
    ways: rows.map((row) => ({ distanceMeters: Number(row[distanceAt]), tags: parseTags(row[tagsAt] ?? '') })),
  };
}
