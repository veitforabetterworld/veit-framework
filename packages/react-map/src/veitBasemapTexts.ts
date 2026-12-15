import { BUILTIN_BASEMAPS, type BasemapDefinition } from '@veit/map';

type BasemapText = { label: string; description: string };

/** Englische Namen der eingebauten Hintergründe; die deutschen stehen in `@veit/map`. */
const EN: Record<string, BasemapText> = {
  osm: { label: 'Standard', description: 'Vector map with streets, paths and place names by zoom.' },
  satellite: { label: 'Satellite', description: 'Satellite imagery with roads and labels on top.' },
  topo: { label: 'Topography', description: 'Topographic map with contour lines (OpenTopoMap).' },
  official: { label: 'Official', description: 'Official shaded relief (basemap.de, Germany only).' },
  cadastral: { label: 'Cadastral', description: 'Official land parcels; the source follows the federal state.' },
};

/**
 * Eingebaute Hintergründe in der Sprache der Karte. Nur die unveränderten Definitionen aus `BUILTIN_BASEMAPS`;
 * eine Kopie mit eigenem Namen (z. B. aus den Texten des Hosts) bleibt, wie sie ist.
 */
export function veitLocalizedBasemaps(basemaps: readonly BasemapDefinition[], locale: string | undefined): BasemapDefinition[] {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  if (short === 'de') return [...basemaps];
  return basemaps.map((basemap) => {
    const text = EN[basemap.id];
    return text && BUILTIN_BASEMAPS.includes(basemap) ? { ...basemap, ...text } : basemap;
  });
}
