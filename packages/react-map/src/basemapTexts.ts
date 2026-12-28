import type { BasemapDefinition } from '@veit/map';

/** Englische Namen der eingebauten Hintergründe; die deutschen stehen in `@veit/map`. */
const EN: Record<string, { label: string; description: string }> = {
  osm: { label: 'Standard', description: 'Vector map with streets, paths and place names by zoom.' },
  satellite: { label: 'Satellite', description: 'Satellite imagery with roads and labels on top.' },
  topo: { label: 'Topography', description: 'Topographic map with contour lines (OpenTopoMap).' },
  official: { label: 'Official', description: 'Official shaded relief (basemap.de, Germany only).' },
  cadastral: { label: 'Cadastral', description: 'Official land parcels; the source follows the federal state.' },
};

/** Name und Beschreibung eines Hintergrunds in der Sprache der Oberfläche. */
export const basemapText = (basemap: BasemapDefinition, locale: string): { label: string; description?: string } => (locale.startsWith('de') ? basemap : (EN[basemap.id] ?? basemap));
