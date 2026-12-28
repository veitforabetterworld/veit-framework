import type { VeitMapTiles } from '../content.js';
import { resolveCadastralSource, resolveCadastralTier, type CadastralTier } from './sources.js';
import { tileZoomOf } from './zoom.js';

function tileUrl(tier: CadastralTier): string {
  if (tier.transport !== 'wms') return tier.url;
  const version = tier.wmsVersion ?? '1.3.0';
  const params = [
    'SERVICE=WMS',
    'REQUEST=GetMap',
    `VERSION=${version}`,
    `LAYERS=${encodeURIComponent(tier.layers)}`,
    `STYLES=${encodeURIComponent(tier.styles ?? '')}`,
    'FORMAT=image/png',
    'TRANSPARENT=false',
    `${version === '1.3.0' ? 'CRS' : 'SRS'}=EPSG:3857`,
    'WIDTH=256',
    'HEIGHT=256',
  ];
  return `${tier.url}${tier.url.includes('?') ? '&' : '?'}${params.join('&')}&BBOX={bbox-epsg-3857}`;
}

/** Flurkarte des Bundeslands in der Kartenmitte, in der zum Zoom passenden Stufe (Übersicht oder ALKIS). */
export function cadastralTiles([lng, lat]: readonly [number, number], zoom: number): VeitMapTiles[] {
  const source = resolveCadastralSource(lat, lng);
  const tier = source ? resolveCadastralTier(source, tileZoomOf(zoom)) : null;
  if (!source || !tier) return [];
  const tiles = (kind: string, url: string): VeitMapTiles => {
    const id = `bm-cadastral-${source.id}-${tier.id}${kind}`;
    return {
      id,
      place: 'underContent',
      source: { type: 'raster', tiles: [url], tileSize: 256, maxzoom: tier.maxNativeZoom ?? 19, attribution: source.attribution.short },
      layers: [{ id, type: 'raster', paint: { 'raster-fade-duration': 0 } }],
    };
  };
  return [tiles('', tileUrl(tier)), ...(tier.labelUrl ? [tiles('-labels', tier.labelUrl)] : [])];
}
