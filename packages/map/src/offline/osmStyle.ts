import type { LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import { localizeLabels } from '../basemaps/labels.js';
import { osmBasemap } from '../basemaps/builtin.js';
import type { BasemapDefinition } from '../basemaps/types.js';
import type { MapTheme } from '../types.js';
import { osmDarkLayers } from './osmDark.js';
import { osmLightLayers } from './osmLight.js';

const SOURCE = 'openmaptiles';
/** Id of the overview, as in `@veit/region-data`. */
const WORLD_REGION = 'world';

export type OsmStyleOptions = {
  /** Where the files of `assets.mjs` are: absolute address without a slash at the end. */
  assets: string;
};

const layersOf = (theme: MapTheme) => (theme === 'dark' ? osmDarkLayers : osmLightLayers);

function style(assets: string, sources: Record<string, SourceSpecification>, layers: LayerSpecification[]): StyleSpecification {
  return {
    version: 8,
    glyphs: `${assets}/fonts/{fontstack}/{range}.pbf`,
    sprite: `${assets}/sprites/ofm`,
    sources,
    layers: structured(layers),
  };
}

/** MapLibre and `attach` change the style they get. */
const structured = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The standard map, with style, fonts and symbols from the app itself instead of from OpenFreeMap. */
export function bundledOsmBasemap(options: OsmStyleOptions & { source: SourceSpecification }): BasemapDefinition {
  return { ...osmBasemap, style: (theme) => style(options.assets, { [SOURCE]: options.source }, layersOf(theme)) };
}

/** From this zoom on the regions draw, below it the overview of the world. */
const REGION_MIN_ZOOM = 6;

/**
 * The same map from files on the device, for MapLibre Native, which reads PMTiles itself but only one file per source.
 * Each layer is drawn for every region before the next layer comes, so borders do not cover each other.
 */
export function regionOsmStyle(options: OsmStyleOptions & { theme: MapTheme; locale: string; regions: ReadonlyArray<{ id: string; url: string }>; extra?: readonly LayerSpecification[] }): StyleSpecification {
  const { assets, theme, locale, regions, extra = [] } = options;
  const sources = Object.fromEntries(regions.map(({ id, url }) => [`${SOURCE}:${id}`, { type: 'vector', url } satisfies SourceSpecification]));
  const world = regions.some((region) => region.id === WORLD_REGION);
  const layers = [...layersOf(theme), ...extra].flatMap((layer): LayerSpecification[] => {
    if (!('source' in layer)) return [layer];
    return regions.flatMap(({ id }) => {
      const minzoom = id === WORLD_REGION || !world ? layer.minzoom : Math.max(layer.minzoom ?? 0, REGION_MIN_ZOOM);
      const maxzoom = id === WORLD_REGION ? Math.min(layer.maxzoom ?? 24, REGION_MIN_ZOOM) : layer.maxzoom;
      if ((minzoom ?? 0) >= (maxzoom ?? 24)) return [];
      return [{ ...layer, id: `${layer.id}:${id}`, source: `${SOURCE}:${id}`, ...(minzoom === undefined ? {} : { minzoom }), ...(maxzoom === undefined ? {} : { maxzoom }) } as LayerSpecification];
    });
  });
  return localizeLabels(style(assets, sources, layers), locale);
}
