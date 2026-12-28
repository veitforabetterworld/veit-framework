import { anchoredMapStyle, BUILTIN_BASEMAPS, loadBasemapStyle, mapStyleWithContent, type BasemapDefinition, type VeitMapContent, type VeitMapView } from '@veit/map';
import type { StyleSpecification } from 'maplibre-gl';
import { mapOutput } from './output';

export type VeitMapImageOptions = {
  basemap: string;
  basemaps?: readonly BasemapDefinition[];
  /** Sprache der Beschriftung. */
  locale: string;
  /** Eigener Stil statt des Hintergrunds. */
  style?: StyleSpecification | null;
  content?: readonly VeitMapContent[];
  bounds: VeitMapView['bounds'];
  width: number;
  height: number;
};

/** Zeichnet einen Ausschnitt ohne Bildschirm, immer hell und genordet, z. B. als Vorschaubild. Liefert eine Data-URI. */
export async function veitMapImage({ basemap, basemaps = BUILTIN_BASEMAPS, locale, style, content = [], bounds, width, height }: VeitMapImageOptions): Promise<string> {
  const chosen = basemaps.find((item) => item.id === basemap) ?? basemaps[0]!;
  const base = style ?? (await loadBasemapStyle(chosen, 'light', locale));
  return mapOutput.image(mapStyleWithContent(anchoredMapStyle(base), content), bounds, { width, height });
}
