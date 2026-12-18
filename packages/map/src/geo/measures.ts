/**
 * Längen und Flächen auf der Kugel. Quelle: Plenivo `utils/mapGeometryMeasures.ts`.
 * Flächen nutzen eine Kugel mit WGS84-Halbachse (keine exakte Ellipsoidfläche); Kanten sind Großkreisbögen.
 */
import { WGS84_RADIUS_M, toLngLat, type LngLat, type LngLatInput } from './coords.js';
import { haversineDistance } from './distance.js';

const R_E = WGS84_RADIUS_M;
const RAD = Math.PI / 180;

type Vec3 = readonly [number, number, number];

function norm(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return l < 1e-15 ? [0, 0, 0] : [v[0] / l, v[1] / l, v[2] / l];
}
function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function unit([lng, lat]: LngLat): Vec3 {
  const c = Math.cos(lat * RAD);
  return [c * Math.cos(lng * RAD), c * Math.sin(lng * RAD), Math.sin(lat * RAD)];
}

/** Großkreisdistanz auf der Kugel R_E (dieselbe wie bei den Flächen), in m. */
export function greatCircleDistanceSphereM(a: LngLatInput, b: LngLatInput): number {
  const [lngA, latA] = toLngLat(a);
  const [lngB, latB] = toLngLat(b);
  const h =
    Math.sin(((latB - latA) * RAD) / 2) ** 2 +
    Math.cos(latA * RAD) * Math.cos(latB * RAD) * Math.sin(((lngB - lngA) * RAD) / 2) ** 2;
  return R_E * 2 * Math.atan2(Math.sqrt(Math.max(0, h)), Math.sqrt(Math.max(0, 1 - h)));
}

/** Ring ohne wiederholten Schlusspunkt. */
function openRing(vertices: readonly LngLatInput[]): LngLat[] {
  const pts = vertices.map(toLngLat);
  if (pts.length < 2) return pts;
  const f = pts[0]!;
  const l = pts[pts.length - 1]!;
  if (Math.abs(f[0] - l[0]) < 1e-9 && Math.abs(f[1] - l[1]) < 1e-9) return pts.slice(0, -1);
  return pts;
}

function dedupe(vertices: readonly LngLatInput[]): LngLat[] {
  const out: LngLat[] = [];
  for (const p of openRing(vertices)) {
    const last = out[out.length - 1];
    if (!last || 1 - dot(unit(last), unit(p)) > 1e-16) out.push(p);
  }
  if (out.length >= 2 && 1 - dot(unit(out[0]!), unit(out[out.length - 1]!)) < 1e-16) out.pop();
  return out;
}

function shoelace(xy: { x: number; y: number }[]): number {
  let s = 0;
  for (let i = 0; i < xy.length; i++) {
    const j = (i + 1) % xy.length;
    s += xy[i]!.x * xy[j]!.y - xy[j]!.x * xy[i]!.y;
  }
  return Math.abs(s / 2);
}

function planarSign(pts: LngLat[]): number {
  if (pts.length < 3) return 1;
  const sx = pts.reduce((a, q) => a + q[0], 0) / pts.length;
  const sy = pts.reduce((a, q) => a + q[1], 0) / pts.length;
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    s += (pts[i]![0] - sx) * (pts[j]![1] - sy) - (pts[j]![0] - sx) * (pts[i]![1] - sy);
  }
  return s >= 0 ? 1 : -1;
}

function pointInPolygon2d(px: number, py: number, poly: readonly { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const { x: xi, y: yi } = poly[i]!;
    const { x: xj, y: yj } = poly[j]!;
    if (yi === yj) continue;
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Projektion in die Tangentialebene am Pol; liegt der Schwerpunkt der Projektion im Polygon, taugt der Pol für den Fächer. */
function poleInside(ringUnit: Vec3[], poleRaw: Vec3): boolean {
  const oz = norm(poleRaw);
  if (Math.hypot(...oz) < 1e-14) return false;
  let ox = cross([0, 0, 1], oz);
  if (Math.hypot(...ox) < 1e-12) ox = cross([1, 0, 0], oz);
  const ex = norm(ox);
  const ey = norm(cross(oz, ex));
  const out: { x: number; y: number }[] = [];
  for (const vr of ringUnit) {
    const v = norm(vr);
    const vz = dot(v, oz);
    if (Math.abs(vz) > 1 - 1e-14) continue;
    const t: Vec3 = [v[0] - oz[0] * vz, v[1] - oz[1] * vz, v[2] - oz[2] * vz];
    out.push({ x: dot(t, ex), y: dot(t, ey) });
  }
  if (out.length !== ringUnit.length || out.length < 3) return false;
  const cx = out.reduce((s, p) => s + p.x, 0) / out.length;
  const cy = out.reduce((s, p) => s + p.y, 0) / out.length;
  return pointInPolygon2d(cx, cy, out);
}

function poleCandidates(ringUnit: Vec3[]): Vec3[] {
  const list: Vec3[] = [];
  const m = ringUnit.length;
  const sum = ringUnit.reduce<[number, number, number]>((s, u) => [s[0] + u[0], s[1] + u[1], s[2] + u[2]], [0, 0, 0]);
  list.push(norm([sum[0] / m, sum[1] / m, sum[2] / m]));
  for (let i = 0; i < m; i += Math.max(1, Math.ceil(m / 10))) list.push(norm(ringUnit[i]!));
  list.push([0, 0, 1], [0, 0, -1]);
  const seen = new Set<string>();
  return list.filter((a) => {
    const k = `${Math.round(a[0] * 1e5)}:${Math.round(a[1] * 1e5)}:${Math.round(a[2] * 1e5)}`;
    if (seen.has(k) || Math.hypot(...a) < 1e-14) return false;
    seen.add(k);
    return true;
  });
}

/** Orientierte Fläche eines sphärischen Dreiecks in Steradiant (Van Oosterom & Strackee). */
function triangleSteradians(a: Vec3, b: Vec3, c: Vec3): number {
  return 2 * Math.atan2(dot(a, cross(b, c)), 1 + dot(a, b) + dot(b, c) + dot(c, a));
}

/** Ebene Fläche in m² (Tangentialebene am Mittelpunkt) – für kleine Flächen und als Rückfall. */
export function polygonAreaPlanarM2(vertices: readonly LngLatInput[]): number {
  const pts = openRing(vertices);
  if (pts.length < 3) return 0;
  const refLat = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const refLng = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cosLat = Math.cos(refLat * RAD);
  return shoelace(pts.map(([lng, lat]) => ({ x: (lng - refLng) * RAD * R_E * cosLat, y: (lat - refLat) * RAD * R_E })));
}

/**
 * Orientierte Fläche eines einfachen sphärischen Polygons in Steradiant (Vorzeichen wie der ebene Umlaufsinn).
 * Ohne geeigneten Fächerpol Rückfall auf die ebene Näherung.
 */
export function sphericalPolygonSignedSteradians(vertices: readonly LngLatInput[]): number {
  const pts = dedupe(vertices);
  if (pts.length < 3) return 0;
  const ringUnit = pts.map(unit);
  const sign = planarSign(pts);
  for (const pole of poleCandidates(ringUnit)) {
    if (!poleInside(ringUnit, pole)) continue;
    let omega = 0;
    for (let i = 0; i < ringUnit.length; i++) omega += triangleSteradians(pole, ringUnit[i]!, ringUnit[(i + 1) % ringUnit.length]!);
    if (!Number.isFinite(omega) || Math.abs(omega) > 10 * Math.PI) continue;
    return sign < 0 ? -Math.abs(omega) : Math.abs(omega);
  }
  const planar = polygonAreaPlanarM2(pts);
  if (!Number.isFinite(planar) || planar <= 0) return 0;
  return (sign >= 0 ? 1 : -1) * (planar / (R_E * R_E));
}

/** Fläche in m², Kanten als Großkreisbögen. */
export function polygonAreaSphericalM2(vertices: readonly LngLatInput[]): number {
  return Math.abs(sphericalPolygonSignedSteradians(vertices)) * R_E * R_E;
}

/** Linienlänge in m (Haversine, mittlerer Erdradius). */
export function polylineLengthMeters(coords: readonly LngLatInput[]): number {
  let s = 0;
  for (let i = 0; i < coords.length - 1; i++) s += haversineDistance(coords[i]!, coords[i + 1]!);
  return s;
}

/** Linienlänge in m auf der Kugel R_E (passend zu den sphärischen Flächen). */
export function polylineLengthMetersSphere(coords: readonly LngLatInput[]): number {
  let s = 0;
  for (let i = 0; i < coords.length - 1; i++) s += greatCircleDistanceSphereM(coords[i]!, coords[i + 1]!);
  return s;
}

/** Näherung der Fläche eines Bandes der Breite `widthMeters` entlang der Linie: Länge × Breite (ohne Enden und Knicke). */
export function polylineBandAreaApproxM2(coords: readonly LngLatInput[], widthMeters: number): number {
  const w = Math.max(0, widthMeters);
  if (w <= 0 || coords.length < 2) return 0;
  return polylineLengthMetersSphere(coords) * w;
}

/** Oberfläche der Kugel 4πR² in m². */
export function sphereSurfaceM2(): number {
  return 4 * Math.PI * R_E * R_E;
}

/** Fläche einer geodätischen Kreisscheibe (Kugelkappe) in m². */
export function geodesicDiskAreaM2(radiusMeters: number): number {
  const r = Math.max(0, radiusMeters);
  if (r <= 0) return 0;
  const ang = r / R_E;
  if (ang >= Math.PI) return 2 * Math.PI * R_E * R_E;
  return 2 * Math.PI * R_E * R_E * (1 - Math.cos(ang));
}

/** Restfläche der Kugel außerhalb der Kappe (invertierter Kreis) in m². */
export function geodesicSphereOutsideDiskAreaM2(radiusMeters: number): number {
  return Math.max(0, sphereSurfaceM2() - geodesicDiskAreaM2(radiusMeters));
}
