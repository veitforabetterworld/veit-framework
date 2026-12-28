import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import type { VeitMapLayer } from './content.js';
import { getMapConfig } from './config.js';

const SMALL = ['match', ['get', 'class'], ['stream', 'ditch', 'drain'], true, false];
const line = (color: string, width: unknown[], opacity: number) => ({
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': color, 'line-width': width, 'line-opacity': opacity },
});

/** Ebenen zu `loadEarlierWaterways`; Farbe der Karte: `osmWaterLineColor(theme)`. */
export function earlierWaterwayLayers(color: string): VeitMapLayer[] {
  const wide = ['interpolate', ['exponential', 1.4], ['zoom'], 6, ['match', ['get', 'class'], 'river', 1.6, 'canal', 1.2, 0.7], 9, ['match', ['get', 'class'], 'river', 2.8, 'canal', 2, 1.2]];
  const thin = ['interpolate', ['exponential', 1.4], ['zoom'], 10, 0.9, 13, 1.7];
  return [
    { id: 'waterway-detail', type: 'line', minzoom: 7, maxzoom: 9, filter: ['!', SMALL], ...line(color, wide, 1) },
    { id: 'waterway-streams', type: 'line', minzoom: 10, maxzoom: 13, filter: SMALL, ...line(color, thin, 0.95) },
  ];
}

type Bounds = [west: number, south: number, east: number, north: number];
type Tile = { z: number; x: number; y: number };

function tileY(lat: number, z: number): number {
  const rad = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z;
}
const tileX = (lng: number, z: number) => ((lng + 180) / 360) * 2 ** z;

function tilesFor([west, south, east, north]: Bounds, z: number, limit: number): Tile[] {
  const last = 2 ** z - 1;
  const clamp = (value: number) => Math.max(0, Math.min(last, Math.floor(value)));
  const tiles: Tile[] = [];
  for (let x = clamp(tileX(west, z)); x <= clamp(tileX(east, z)); x++) {
    for (let y = clamp(tileY(north, z)); y <= clamp(tileY(south, z)); y++) tiles.push({ z, x, y });
  }
  const [cx, cy] = [tileX((west + east) / 2, z) - 0.5, (tileY(north, z) + tileY(south, z)) / 2 - 0.5];
  const far = (tile: Tile) => (tile.x - cx) ** 2 + (tile.y - cy) ** 2;
  return tiles.sort((a, b) => far(a) - far(b)).slice(0, limit);
}

async function template(signal?: AbortSignal): Promise<string | null> {
  const { planet } = getMapConfig();
  if ('tiles' in planet) return planet.tiles[0] ?? null;
  const body = (await (await fetch(planet.url, { signal })).json()) as { tiles?: string[] };
  return body.tiles?.[0] ?? null;
}

async function waterways(url: string, tile: Tile, small: boolean, signal?: AbortSignal): Promise<GeoJSON.Feature[]> {
  const response = await fetch(url.replace('{z}', String(tile.z)).replace('{x}', String(tile.x)).replace('{y}', String(tile.y)), { signal });
  if (!response.ok) return [];
  const layer = new VectorTile(new PbfReader(new Uint8Array(await response.arrayBuffer()))).layers.waterway;
  const features: GeoJSON.Feature[] = [];
  for (let i = 0; layer && i < layer.length; i++) {
    const feature = layer.feature(i);
    const name = String(feature.properties.class ?? '');
    if (small && !['stream', 'ditch', 'drain'].includes(name)) continue;
    features.push({ ...(feature.toGeoJSON(tile.x, tile.y, tile.z) as GeoJSON.Feature), properties: { class: name } });
  }
  return features;
}

/**
 * Flüsse und Bäche früher als die Kacheln sie liefern (Flüsse ab Zoom 9, Bäche ab 13): liest dafür die feineren Kacheln
 * im Ausschnitt. `null`, wo die Karte sie selbst zeichnet.
 */
export async function loadEarlierWaterways(view: { bounds: Bounds; zoom: number }, signal?: AbortSignal): Promise<GeoJSON.FeatureCollection | null> {
  const small = view.zoom >= 10 && view.zoom < 13;
  if (!small && !(view.zoom >= 7 && view.zoom < 9)) return null;
  const url = await template(signal);
  if (!url) return null;
  const parts = await Promise.all(tilesFor(view.bounds, small ? 13 : 9, small ? 64 : 40).map((tile) => waterways(url, tile, small, signal).catch(() => [])));
  return { type: 'FeatureCollection', features: parts.flat() };
}
