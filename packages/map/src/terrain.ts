import type { RasterDEMSourceSpecification } from 'maplibre-gl';
import { getMapConfig } from './config.js';

/** Raster-DEM (Terrarium encoding, global SRTM-based tiles). */
export const TERRAIN_DEM_SOURCE_ID = 'terrain-dem';
export const TERRAIN_ATTRIBUTION = 'Geländemodell © Mapzen · SRTM';

export function terrainDemSource(): RasterDEMSourceSpecification {
  return { type: 'raster-dem', tiles: [getMapConfig().terrain.tilesUrl], encoding: 'terrarium', tileSize: 256, maxzoom: 15 };
}
