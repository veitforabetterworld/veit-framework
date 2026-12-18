/** Photon (komoot) für die Live-Suche beim Tippen. Quelle: Plenivo `utils/osmSearch.ts`. */
import { clampLimit, dedupeResults, VeitSearchError, type FetchLike, type VeitPlaceResult, type VeitPlaceSearchProvider } from './types.js';

export type PhotonFeatureProperties = {
  osm_id?: number;
  osm_type?: string;
  osm_key?: string;
  osm_value?: string;
  name?: string;
  street?: string;
  housenumber?: string;
  postcode?: string;
  city?: string;
  locality?: string;
  district?: string;
  state?: string;
  country?: string;
  /** `[minLon, maxLat, maxLon, minLat]` */
  extent?: [number, number, number, number];
};

export type PhotonFeature = {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: PhotonFeatureProperties;
};

export const PHOTON_URL = 'https://photon.komoot.io/api/';

function photonCity(p: PhotonFeatureProperties): string {
  return (p.city || p.locality || p.district || '').trim();
}

/** „Straße Nr, Ort“, „Name, Ort“ oder Ort/Land. */
export function formatPhotonLabel(p: PhotonFeatureProperties): string {
  const city = photonCity(p);
  const street = p.street?.trim();
  const name = p.name?.trim();
  const nr = p.housenumber?.trim();
  if (street && nr) return city ? `${street} ${nr}, ${city}` : `${street} ${nr}`;
  if (name) return city && !name.toLowerCase().includes(city.toLowerCase()) ? `${name}, ${city}` : name;
  if (street) return city ? `${street}, ${city}` : street;
  return city || p.state?.trim() || '';
}

export function formatPhotonSubtitle(p: PhotonFeatureProperties): string | undefined {
  const label = formatPhotonLabel(p);
  const joined = [photonCity(p), p.state?.trim()].filter(Boolean).join(', ');
  return !joined || label.includes(joined) ? undefined : joined;
}

export function parsePhotonFeatures(features: readonly PhotonFeature[]): VeitPlaceResult[] {
  const out: VeitPlaceResult[] = [];
  for (const f of features) {
    const [lng, lat] = f.geometry?.coordinates ?? [];
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const props = f.properties ?? {};
    const label = formatPhotonLabel(props);
    if (!label) continue;
    const r: VeitPlaceResult = {
      id: `ph-${props.osm_type ?? 'N'}-${props.osm_id ?? 0}-${out.length}`,
      label,
      lat: lat!,
      lng: lng!,
      source: 'photon',
    };
    const subtitle = formatPhotonSubtitle(props);
    if (subtitle) r.subtitle = subtitle;
    if (props.osm_key) r.kind = props.osm_value ? `${props.osm_key}/${props.osm_value}` : props.osm_key;
    const e = props.extent;
    if (Array.isArray(e) && e.length === 4 && e.every(Number.isFinite)) r.bbox = [e[0], e[3], e[2], e[1]];
    out.push(r);
  }
  return dedupeResults(out);
}

export type PhotonProviderOptions = { url?: string; lang?: string; fetch?: FetchLike };

/** Anbieter für Photon; Suchbegriffe unter 2 Zeichen liefern nichts. */
export function photonProvider(opts: PhotonProviderOptions = {}): VeitPlaceSearchProvider {
  return {
    id: 'photon',
    async search(query, ctx) {
      const q = query.trim();
      if (q.length < 2) return [];
      const url = new URL(opts.url ?? PHOTON_URL);
      url.searchParams.set('q', q);
      url.searchParams.set('lang', ctx.lang ?? opts.lang ?? 'de');
      url.searchParams.set('limit', String(clampLimit(ctx.limit, 15)));
      if (ctx.near && Number.isFinite(ctx.near.lat) && Number.isFinite(ctx.near.lng)) {
        url.searchParams.set('lat', String(ctx.near.lat));
        url.searchParams.set('lon', String(ctx.near.lng));
      }
      const res = await (opts.fetch ?? fetch)(url.toString(), { headers: { Accept: 'application/json' }, signal: ctx.signal });
      if (!res.ok) throw new VeitSearchError('http_error', 'photon', res.status);
      const data = (await res.json()) as { features?: PhotonFeature[] };
      return parsePhotonFeatures(data.features ?? []);
    },
  };
}
