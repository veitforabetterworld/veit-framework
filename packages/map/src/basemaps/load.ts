import type { StyleSpecification } from 'maplibre-gl';
import type { MapTheme } from '../types.js';
import { localizeLabels } from './labels.js';
import type { BasemapDefinition } from './types.js';

/** Leere Fläche mit allem, was die App zeichnet, solange der Stil nicht geladen werden kann (kein Internet). */
export function blankBasemapStyle(theme: MapTheme): StyleSpecification {
  return {
    version: 8,
    sources: {},
    layers: [{ id: 'bm-blank-background', type: 'background', paint: { 'background-color': theme === 'dark' ? '#10141a' : '#f2f3f0' } }],
  };
}

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Relative Adressen gegen die des Stils auflösen; ein Stil als Objekt hat keine eigene Adresse mehr. */
export function absoluteStyleUrls(style: StyleSpecification, base: string): StyleSpecification {
  const abs = (url: string) => (/^[a-z][a-z0-9+.-]*:/i.test(url) ? url : decodeURI(new URL(url, base).toString()));
  const sources = Object.fromEntries(
    Object.entries(style.sources).map(([id, source]) => {
      const next = { ...source } as { url?: string; tiles?: string[] };
      if (next.url) next.url = abs(next.url);
      if (next.tiles) next.tiles = next.tiles.map(abs);
      return [id, next as typeof source];
    }),
  );
  const out: StyleSpecification = { ...style, sources };
  if (style.glyphs) out.glyphs = abs(style.glyphs);
  if (typeof style.sprite === 'string') out.sprite = abs(style.sprite);
  else if (style.sprite) out.sprite = style.sprite.map((sprite) => ({ ...sprite, url: abs(sprite.url) }));
  return out;
}

const loaded = new Map<string, Promise<StyleSpecification>>();

/** Fertiger Stil eines Hintergrunds, beschriftet in `locale`. Geladene Stile bleiben im Speicher, ein Fehlschlag nicht. */
export async function loadBasemapStyle(basemap: BasemapDefinition, theme: MapTheme, locale: string, request: typeof fetch = fetch): Promise<StyleSpecification> {
  const own = basemap.style(theme);
  let style: StyleSpecification;
  if (typeof own === 'string') {
    let pending = loaded.get(own);
    if (!pending) {
      pending = request(own).then(async (response) => {
        if (!response.ok) throw new Error(`style ${response.status}`);
        return absoluteStyleUrls((await response.json()) as StyleSpecification, own);
      });
      loaded.set(own, pending);
      pending.catch(() => loaded.delete(own));
    }
    style = await pending;
  } else style = own;
  return localizeLabels(basemap.adapt?.(copy(style), theme) ?? copy(style), locale);
}
