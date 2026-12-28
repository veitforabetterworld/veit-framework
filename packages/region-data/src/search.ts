import { PLACE_KINDS, type PlaceIndex, type PlaceKind, type PlaceRecord } from './placeIndex.js';
import { findHouse, isHouseNumber, words } from './text.js';

export type FoundPlace = {
  /** The same for the same place in every region. */
  id: string;
  kind: PlaceKind | 'address';
  name: string;
  context: string;
  type?: string;
  lng: number;
  lat: number;
  score: number;
};

export type PlaceQuery = { text: string; near?: { lng: number; lat: number } | null; limit?: number };

const WEIGHT: Record<PlaceKind, number> = {
  city: 60, town: 45, airport: 40, village: 32, suburb: 28, station: 26, hamlet: 18, street: 22, peak: 16, water: 16, park: 14, poi: 12,
};
/** So many records are read to compare the names; chosen before by kind and distance. */
const READ_LIMIT = 80;

const kilometers = (a: { lng: number; lat: number }, b: { lng: number; lat: number }) =>
  Math.hypot((a.lng - b.lng) * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180)), a.lat - b.lat) * 111.2;
/** 0 to 40: a street around the corner beats a village far away, but not a big city. */
const nearness = (km: number) => 40 / (1 + km / 8);

/** Searches one region. Results of several regions can be merged by `score`. */
export async function searchPlaces(index: PlaceIndex, { text, near, limit = 8 }: PlaceQuery): Promise<FoundPlace[]> {
  const wanted = words(text);
  if (!wanted.length) return [];
  // A number behind a name is first tried as house number, else as part of the name (`17. Juni`).
  const number = wanted.length > 1 ? wanted.find(isHouseNumber) : undefined;
  const found = number ? await match(index, wanted.filter((word) => word !== number), number, near, limit) : [];
  if (found.some((place) => place.kind === 'address')) return found;
  const plain = await match(index, wanted, undefined, near, limit);
  // The street without the number is better than nothing.
  if (plain.length || found.length) return plain.length ? plain : found;
  // Postcodes are not in the map data.
  const named = wanted.filter((word) => !/^\d{4,}$/.test(word));
  return named.length && named.length < wanted.length ? searchPlaces(index, { text: named.join(' '), near, limit }) : [];
}

async function match(index: PlaceIndex, wanted: string[], number: string | undefined, near: PlaceQuery['near'], limit: number): Promise<FoundPlace[]> {
  const long = wanted.filter((word) => [...word].length >= 3);
  const looked = long.length ? long : wanted.slice(-1);
  let ids: Set<number> | null = null;
  for (const word of looked) {
    let some = await index.find(word);
    // Nothing starts like this: allow one mistake.
    if (!some.size && word.length > 3) some = await index.find(word, true);
    const before = ids as Set<number> | null;
    ids = before ? new Set([...some].filter((id) => before.has(id))) : some;
    if (!ids.size) return [];
  }

  const { kinds } = index.header;
  const kindOf = (id: number) => {
    let kind = kinds.length - 1;
    while (kind > 0 && kinds[kind]! > id) kind--;
    return PLACE_KINDS[kind]!;
  };
  let chosen = [...ids!].sort((a, b) => a - b);
  if (chosen.length > READ_LIMIT) {
    const rated = await Promise.all(
      chosen.slice(0, 20_000).map(async (id) => {
        const [lng, lat] = near ? await index.point(id) : [0, 0];
        return { id, rate: WEIGHT[kindOf(id)] + (near ? nearness(kilometers(near, { lng, lat })) : 0) };
      }),
    );
    chosen = rated.sort((a, b) => b.rate - a.rate || a.id - b.id).slice(0, READ_LIMIT).map(({ id }) => id);
  }

  const results: FoundPlace[] = [];
  for (const id of chosen) {
    const place = await index.record(id);
    const result = rate(place, wanted, looked, number, near ?? null);
    if (result) results.push(result);
  }
  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}

function rate(place: PlaceRecord, wanted: string[], looked: string[], number: string | undefined, near: { lng: number; lat: number } | null): FoundPlace | null {
  const name = words(place.name);
  const other = words([...(place.also ?? []), place.context].join(' '));
  let exact = 0;
  let inName = 0;
  for (const word of wanted) {
    if (name.some((own) => own.startsWith(word))) inName++;
    // Short words were not looked up yet.
    else if (!looked.includes(word) && !other.some((own) => own.startsWith(word))) return null;
    if (name.includes(word)) exact++;
  }
  let { lng, lat } = place;
  let label = place.name;
  let kind: FoundPlace['kind'] = place.kind;
  if (number && place.kind === 'street') {
    const house = place.houses && findHouse(place.houses, number);
    if (house) {
      label = `${place.name} ${house[0]}`;
      lng += house[1] / 1e5;
      lat += house[2] / 1e5;
      kind = 'address';
    }
  }
  const score =
    WEIGHT[place.kind] +
    (inName / wanted.length) * 30 +
    (exact === name.length ? 25 : name[0]?.startsWith(wanted[0]!) ? 10 : 0) +
    (kind === 'address' ? 30 : 0) +
    (near ? nearness(kilometers(near, { lng, lat })) : 0);
  return { id: `${kind}:${label}:${lng.toFixed(4)}:${lat.toFixed(4)}`, kind, name: label, context: place.context, ...(place.type ? { type: place.type } : {}), lng, lat, score };
}

/** Best results of several regions; places near a border are in both. */
export function mergePlaces(lists: readonly FoundPlace[][], limit = 8): FoundPlace[] {
  const best = new Map<string, FoundPlace>();
  for (const place of lists.flat().sort((a, b) => b.score - a.score)) {
    const same = [...best.values()].some((other) => other.name === place.name && other.kind === place.kind && kilometers(other, place) < 0.3);
    if (!same) best.set(place.id, place);
    if (best.size >= limit) break;
  }
  return [...best.values()];
}
