import { getMapConfig } from './config.js';
import type { VeitMapTiles } from './content.js';

/** OpenFreeMap planet tiles (OpenMapTiles schema, OSM buildings with render_height). */
export const BUILDINGS3D_SOURCE_ID = 'osm-buildings-vt';
export const BUILDINGS3D_LAYER_ID = 'osm-buildings-3d';
export const BUILDINGS3D_ATTRIBUTION = '3D-Gebäude © OpenFreeMap · OpenMapTiles · OSM';

export const BUILDING_HEIGHT = ['max', ['coalesce', ['get', 'render_height'], 0], 5];
export const BUILDING_COLOR = [
  'case',
  ['has', 'colour'],
  ['to-color', ['get', 'colour']],
  ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8], 6, 'hsl(32, 14%, 78%)', 14, 'hsl(26, 10%, 70%)', 28, 'hsl(220, 6%, 62%)'],
];

/** 3D-Gebäude aus OSM (Simple 3D Buildings) als Inhalt unter allem, was die App zeichnet. */
export function buildings3dTiles(): VeitMapTiles {
  return {
    id: BUILDINGS3D_SOURCE_ID,
    place: 'underContent',
    // Coarser tiles merge whole blocks into one outline, which would stand there as a huge box while loading.
    source: { type: 'vector', ...getMapConfig().planet, minzoom: 14, maxzoom: 14 },
    layers: [
      {
        id: BUILDINGS3D_LAYER_ID,
        type: 'fill-extrusion',
        'source-layer': 'building',
        minzoom: 14,
        filter: ['!=', ['get', 'hide_3d'], true],
        paint: {
          'fill-extrusion-color': BUILDING_COLOR,
          'fill-extrusion-height': BUILDING_HEIGHT,
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 1,
          'fill-extrusion-vertical-gradient': true,
        },
      },
    ],
  };
}
