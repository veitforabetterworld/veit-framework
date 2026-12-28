import type { LayerSpecification, RasterSourceSpecification, StyleSpecification, VectorSourceSpecification } from 'maplibre-gl';

/** Wo ein Inhalt liegt: über der Karte (Standard), unter ihrer Beschriftung oder unter allen Inhalten (Gebäude, Flurkarte). */
export type VeitMapPlace = 'top' | 'underLabels' | 'underContent';

/** Ebene ohne `source`: die kommt aus dem Inhalt, zu dem sie gehört. Die `id` ist über alle Inhalte eindeutig. */
export type VeitMapLayer = {
  id: string;
  type: 'fill' | 'line' | 'circle' | 'symbol' | 'heatmap' | 'fill-extrusion' | 'raster';
  'source-layer'?: string;
  filter?: unknown;
  paint?: Record<string, unknown>;
  layout?: Record<string, unknown>;
  minzoom?: number;
  maxzoom?: number;
};

/** Eigene Formen als GeoJSON. `press`: ein Tipp darauf steht in den Treffern von `onPress`. */
export type VeitMapShapes = {
  id: string;
  data: GeoJSON.FeatureCollection;
  layers: readonly VeitMapLayer[];
  press?: boolean;
  cluster?: { radius: number; maxZoom: number };
  place?: VeitMapPlace;
};

/** Kacheln (Vektor oder Raster) samt Ebenen. */
export type VeitMapTiles = {
  id: string;
  source: VectorSourceSpecification | RasterSourceSpecification;
  layers: readonly VeitMapLayer[];
  place?: VeitMapPlace;
};

/** Was auf einer Karte liegt, von unten nach oben. Browser, App, Globus und Druck zeichnen dieselbe Liste. */
export type VeitMapContent = VeitMapShapes | VeitMapTiles;

export const isVeitMapShapes = (item: VeitMapContent): item is VeitMapShapes => 'data' in item;

/** Unsichtbare Ebenen in jedem Stil: davor kommt, was unter den Inhalten bzw. unter der Beschriftung liegt. */
export const VEIT_MAP_ANCHORS = { underLabels: 'veit-labels', underContent: 'veit-content' } as const;

const anchor = (id: string): LayerSpecification => ({ id, type: 'background', layout: { visibility: 'none' } });

/** Der Stil eines Hintergrunds mit den Ankern, an denen die Inhalte hängen. */
export function anchoredMapStyle(style: StyleSpecification): StyleSpecification {
  const labels = style.layers.findIndex((layer) => layer.type === 'symbol');
  const at = labels < 0 ? style.layers.length : labels;
  return { ...style, layers: [...style.layers.slice(0, at), anchor(VEIT_MAP_ANCHORS.underLabels), ...style.layers.slice(at), anchor(VEIT_MAP_ANCHORS.underContent)] };
}

/** Quelle eines Inhalts, wie MapLibre sie erwartet. */
export function mapContentSource(item: VeitMapContent): StyleSpecification['sources'][string] {
  if (!isVeitMapShapes(item)) return item.source;
  return { type: 'geojson', data: item.data, ...(item.cluster ? { cluster: true, clusterRadius: item.cluster.radius, clusterMaxZoom: item.cluster.maxZoom } : {}) };
}

/** Ebenen aller Inhalte samt Quelle in Zeichenreihenfolge, je Platz. */
export function mapContentLayers(content: readonly VeitMapContent[], place: VeitMapPlace): LayerSpecification[] {
  return content.filter((item) => (item.place ?? 'top') === place).flatMap((item) => item.layers.map((layer) => ({ ...layer, source: item.id }) as LayerSpecification));
}

/** Ein fertiger Stil mit allem darauf, für den Aufbau der Karte und für Bilder ohne Karte (Druck, Vorschau). */
export function mapStyleWithContent(anchored: StyleSpecification, content: readonly VeitMapContent[]): StyleSpecification {
  const sources = { ...anchored.sources };
  for (const item of content) sources[item.id] = mapContentSource(item);
  const layers = anchored.layers.flatMap((layer) => {
    if (layer.id === VEIT_MAP_ANCHORS.underLabels) return [...mapContentLayers(content, 'underLabels'), layer];
    if (layer.id === VEIT_MAP_ANCHORS.underContent) return [...mapContentLayers(content, 'underContent'), layer];
    return [layer];
  });
  return { ...anchored, sources, layers: [...layers, ...mapContentLayers(content, 'top')] };
}

/** Quellenangaben der Kacheln auf der Karte. */
export function mapContentAttribution(content: readonly VeitMapContent[]): string[] {
  return content.flatMap((item) => (!isVeitMapShapes(item) && item.source.attribution ? [item.source.attribution] : []));
}
