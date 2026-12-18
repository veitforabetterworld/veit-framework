/**
 * Großkreise, geodätische Kreise und Rechtecke (Kugel mit WGS84-Halbachse). Alle Punkte als `[lng, lat]`.
 * Quelle: Plenivo `utils/mapGeodesic.ts` (dort `[lat, lng]`).
 */
import { WGS84_RADIUS_M, toLngLat, type LngLat, type LngLatInput } from './coords.js';
import { geodesicDestination, normalizeLng } from './distance.js';

const RAD = Math.PI / 180;

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

/**
 * Größte Kantenlänge (m) für die Verdichtung je MapLibre-Zoom: weit herausgezoomt kürzere Stücke, damit Großkreise
 * und Projektion sichtbar gekrümmt bleiben.
 */
export function maxEdgeMetersForMapZoom(zoom: number): number {
  const z = Math.max(0, Math.min(22, zoom + 1));
  if (z <= 3) return 120_000;
  if (z <= 5) return 80_000;
  if (z <= 7) return 40_000;
  if (z <= 9) return 20_000;
  if (z <= 11) return 10_000;
  if (z <= 14) return 5_000;
  return 2_500;
}

/**
 * Längengrade so anpassen, dass benachbarte Punkte höchstens 180° auseinanderliegen. Nötig für Linien über den
 * ±180°-Meridian, sonst verbindet die Karte +179° mit −179° quer über die Welt.
 */
export function unwrapLongitudes(points: readonly LngLat[]): LngLat[] {
  if (points.length === 0) return [];
  const out: LngLat[] = [];
  let prev = normalizeLng(points[0]![0]);
  out.push([prev, points[0]![1]]);
  for (let i = 1; i < points.length; i++) {
    let lng = normalizeLng(points[i]![0]);
    while (lng - prev > 180) lng -= 360;
    while (lng - prev < -180) lng += 360;
    out.push([lng, points[i]![1]]);
    prev = lng;
  }
  return out;
}

/** Geschlossener Ring (erster = letzter Punkt): Längengrade entpacken, Schluss bleibt exakt der erste Punkt. */
export function unwrapClosedRing(ring: readonly LngLat[]): LngLat[] {
  if (ring.length < 2) return ring.map((p) => [p[0], p[1]]);
  const u = unwrapLongitudes(ring);
  const f = u[0]!;
  u[u.length - 1] = [f[0], f[1]];
  return u;
}

function toCartesian([lng, lat]: LngLat): [number, number, number] {
  const cl = Math.cos(lat * RAD);
  return [cl * Math.cos(lng * RAD), cl * Math.sin(lng * RAD), Math.sin(lat * RAD)];
}

function fromCartesian(x: number, y: number, z: number): LngLat {
  const len = Math.hypot(x, y, z);
  if (len < 1e-15) return [0, 0];
  const lat = Math.asin(clamp(z / len, -1, 1)) / RAD;
  const lng = Math.atan2(y / len, x / len) / RAD;
  return [normalizeLng(lng), lat];
}

/** Stützpunkte auf dem Großkreis von a nach b, Abstand höchstens `maxSegmentMeters` (mindestens 500 m). */
function greatCircleArc(a: LngLat, b: LngLat, maxSegmentMeters: number): LngLat[] {
  const u = toCartesian(a);
  const v = toCartesian(b);
  const omega = Math.acos(clamp(u[0] * v[0] + u[1] * v[1] + u[2] * v[2], -1, 1));
  const arcMeters = omega * WGS84_RADIUS_M;
  const maxSeg = Math.max(500, maxSegmentMeters);
  if (!Number.isFinite(arcMeters) || arcMeters <= maxSeg || omega < 1e-12) return [a, b];
  const n = Math.min(512, Math.max(2, Math.ceil(arcMeters / maxSeg)));
  const sinOmega = Math.sin(omega);
  const out: LngLat[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (sinOmega < 1e-10) {
      out.push(fromCartesian(u[0] + t * (v[0] - u[0]), u[1] + t * (v[1] - u[1]), u[2] + t * (v[2] - u[2])));
    } else {
      const s0 = Math.sin((1 - t) * omega) / sinOmega;
      const s1 = Math.sin(t * omega) / sinOmega;
      out.push(fromCartesian(s0 * u[0] + s1 * v[0], s0 * u[1] + s1 * v[1], s0 * u[2] + s1 * v[2]));
    }
  }
  return out;
}

/** Offene Linie: jede Kante als Großkreis verdichtet, Längengrade entpackt. */
export function densifyLineGeodesic(points: readonly LngLatInput[], maxSegmentMeters: number): LngLat[] {
  const pts = points.map(toLngLat);
  if (pts.length < 2) return pts;
  const out: LngLat[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const seg = greatCircleArc(pts[i]!, pts[i + 1]!, maxSegmentMeters);
    for (let j = i === 0 ? 0 : 1; j < seg.length; j++) out.push(seg[j]!);
  }
  return unwrapLongitudes(out);
}

/**
 * Fläche (Ring mit oder ohne wiederholten ersten Punkt): Kanten als Großkreise; Ergebnis ist geschlossen
 * (letzter Punkt = erster).
 */
export function densifyRingGeodesic(vertices: readonly LngLatInput[], maxSegmentMeters: number): LngLat[] {
  let v = vertices.map(toLngLat);
  if (v.length >= 2) {
    const f = v[0]!;
    const l = v[v.length - 1]!;
    if (Math.abs(f[0] - l[0]) < 1e-5 && Math.abs(f[1] - l[1]) < 1e-5) v = v.slice(0, -1);
  }
  const n = v.length;
  if (n < 2) return vertices.map(toLngLat);
  const out: LngLat[] = [];
  for (let i = 0; i < n; i++) {
    const seg = greatCircleArc(v[i]!, v[(i + 1) % n]!, maxSegmentMeters);
    for (let j = i === 0 ? 0 : 1; j < seg.length; j++) out.push(seg[j]!);
  }
  const first = out[0]!;
  const last = out[out.length - 1]!;
  if (first[0] !== last[0] || first[1] !== last[1]) out.push([first[0], first[1]]);
  return unwrapClosedRing(out);
}

export type GeodesicCircleOptions = {
  /** Größte Kantenlänge in Metern (mindestens 1000, Standard 50 km). */
  maxSegmentMeters?: number;
  /** Mindestzahl Ecken (Standard 48). */
  minSteps?: number;
  /** Höchstzahl Ecken (Standard 360). */
  maxSteps?: number;
};

/**
 * Geodätischer Kreis (Radius entlang der Erdoberfläche) als geschlossener Ring. Nicht mit einem Kreis in
 * Mercator-Pixeln verwechseln.
 */
export function geodesicCircleToRing(
  center: LngLatInput,
  radiusMeters: number,
  options?: GeodesicCircleOptions,
): LngLat[] {
  const c = toLngLat(center);
  const maxSeg = Math.max(1000, options?.maxSegmentMeters ?? 50_000);
  const minSteps = options?.minSteps ?? 48;
  const maxSteps = options?.maxSteps ?? 360;
  const rad = Math.max(1, radiusMeters);
  const circumference = 2 * Math.PI * WGS84_RADIUS_M * Math.sin(rad / WGS84_RADIUS_M);
  const steps = Math.min(maxSteps, Math.max(minSteps, Math.ceil(circumference / maxSeg)));
  const pts: LngLat[] = [];
  for (let i = 0; i < steps; i++) pts.push(geodesicDestination(c, (360 * i) / steps, rad));
  return unwrapClosedRing([...pts, pts[0]!]);
}

/** Ecke eines Rechtecks relativ zum Mittelpunkt (lokale x/y in Metern, dann geodätisch abgetragen). */
function rectangleCorner(center: LngLat, localXM: number, localYM: number, rotationDeg: number): LngLat {
  const rot = rotationDeg * RAD;
  const eastM = localXM * Math.sin(rot) + localYM * Math.sin(rot + Math.PI / 2);
  const northM = localXM * Math.cos(rot) + localYM * Math.cos(rot + Math.PI / 2);
  const dist = Math.hypot(eastM, northM);
  if (dist < 1e-9) return [center[0], center[1]];
  return geodesicDestination(center, Math.atan2(eastM, northM) / RAD, dist);
}

/**
 * Geodätisches Rechteck: Breite und Höhe in Metern, `rotationDeg` = Peilung der Breitenachse (Nord = 0°).
 * Ergebnis ist ein geschlossener, verdichteter Ring.
 */
export function geodesicRectangleToRing(
  center: LngLatInput,
  widthM: number,
  heightM: number,
  rotationDeg: number,
  options?: { maxSegmentMeters?: number },
): LngLat[] {
  const c = toLngLat(center);
  const hw = Math.max(1, widthM) / 2;
  const hh = Math.max(1, heightM) / 2;
  const corners: LngLat[] = [
    rectangleCorner(c, -hw, -hh, rotationDeg),
    rectangleCorner(c, hw, -hh, rotationDeg),
    rectangleCorner(c, hw, hh, rotationDeg),
    rectangleCorner(c, -hw, hh, rotationDeg),
  ];
  return densifyRingGeodesic(corners, options?.maxSegmentMeters ?? 50_000);
}

/**
 * Kreis als einfaches Polygon mit `steps` Ecken (Standard 32, geschlossen), mittlerer Erdradius. Für Exporte und
 * Vorschauen; für genaue Darstellung `geodesicCircleToRing`.
 */
export function circleToPolygon(center: LngLatInput, radiusM: number, steps = 32): LngLat[] {
  const [lng0, lat0] = toLngLat(center);
  const ang = radiusM / 6371000;
  const lat0r = lat0 * RAD;
  const out: LngLat[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI;
    const lat = Math.asin(Math.sin(lat0r) * Math.cos(ang) + Math.cos(lat0r) * Math.sin(ang) * Math.cos(a));
    const lng = lng0 * RAD + Math.atan2(Math.sin(a) * Math.sin(ang) * Math.cos(lat0r), Math.cos(ang) - Math.sin(lat0r) * Math.sin(lat));
    out.push([lng / RAD, lat / RAD]);
  }
  return out;
}

/** Schließt einen Ring (letzter Punkt = erster), wenn er mindestens 3 Punkte hat und offen ist. */
export function closeRing<T extends LngLatInput>(ring: readonly T[]): T[] {
  if (ring.length < 3) return [...ring];
  const f = toLngLat(ring[0]!);
  const l = toLngLat(ring[ring.length - 1]!);
  if (f[0] === l[0] && f[1] === l[1]) return [...ring];
  return [...ring, ring[0]!];
}
