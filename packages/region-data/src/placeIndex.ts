import { inflateSync } from 'fflate';

/** Reads a part of a file. Every platform brings one along. */
export type ReadBytes = (offset: number, length: number) => Promise<Uint8Array>;

export type PlaceKind = 'city' | 'town' | 'village' | 'suburb' | 'hamlet' | 'airport' | 'station' | 'street' | 'peak' | 'water' | 'park' | 'poi';
/** Most important first: the records of the file are in this order. */
export const PLACE_KINDS: readonly PlaceKind[] = ['city', 'town', 'airport', 'village', 'suburb', 'station', 'hamlet', 'street', 'peak', 'water', 'park', 'poi'];

export type PlaceRecord = {
  kind: PlaceKind;
  name: string;
  lng: number;
  lat: number;
  /** Where it is, from small to large: `Nordend, Frankfurt am Main`. */
  context: string;
  /** Points of interest: class of the map data, e.g. `restaurant`. */
  type?: string;
  /** Other names it is found by. */
  also?: string[];
  /** Streets: numbers with the distance from the point above in 1e-5 degrees, as text: `12a 34 -56 14 40 -50`. */
  houses?: string;
};

/** `[kind, name, lng, lat, context, type, also, houses]`, coordinates in 1e-5 degrees. */
export type StoredRecord = [number, string, number, number, string?, (string | 0)?, (string[] | 0)?, string?];

export type PlaceIndexHeader = {
  version: 1;
  /** Position of everything below behind the header. */
  count: number;
  bounds: [number, number, number, number];
  /** First id of each kind of `PLACE_KINDS`. */
  kinds: number[];
  /** Coordinates of all records, two bytes each for lng and lat within `bounds`. */
  points: number;
  /** First id, offset and length of each block of records. */
  records: Array<[number, number, number]>;
  /** First word, offset and length of each block of words, offset of its lists of ids. */
  words: Array<[string, number, number, number]>;
};

export const MAGIC = 'VPI1';
export const POINT_BYTES = 4;
/** Marks the prepared lists for one and two letters. */
export const SHORT = '\u0001';

const text = new TextDecoder();
const json = <T>(bytes: Uint8Array): T => JSON.parse(text.decode(inflateSync(bytes))) as T;

/** Ids of the records that contain a word, ascending, which is by importance. */
export function readIds(bytes: Uint8Array): number[] {
  const ids: number[] = [];
  let id = -1;
  for (let at = 0; at < bytes.length; ) {
    let value = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = bytes[at++]!;
      value += (byte & 127) * 2 ** shift;
      shift += 7;
    } while (byte & 128);
    id += value + 1;
    ids.push(id);
  }
  return ids;
}

export type PlaceIndex = {
  header: PlaceIndexHeader;
  /** Ids for all words that start with `prefix`. `similar`: also with one letter wrong. */
  find(prefix: string, similar?: boolean): Promise<Set<number>>;
  point(id: number): Promise<[number, number]>;
  record(id: number): Promise<PlaceRecord>;
};

type WordEntry = [word: string, bytes: number];

/** Opens an index file; only what a query needs is read. */
export async function openPlaceIndex(read: ReadBytes, cached = true): Promise<PlaceIndex> {
  const start = await read(0, 8);
  if (text.decode(start.subarray(0, 4)) !== MAGIC) throw new Error('place index: unknown format');
  const length = new DataView(start.buffer, start.byteOffset).getUint32(4);
  const header = json<PlaceIndexHeader>(await read(8, length));
  const base = 8 + length;
  const at = (offset: number, size: number) => read(base + offset, size);
  const [west, south, east, north] = header.bounds;

  let points: Promise<Uint8Array> | null = null;
  const blocks = new Map<number, Promise<StoredRecord[]>>();

  async function wordBlock(index: number): Promise<WordEntry[]> {
    const [, offset, size] = header.words[index]!;
    return json<WordEntry[]>(await at(offset, size));
  }

  /** Last block whose first word is not after `word`. */
  function blockOf(word: string): number {
    let low = 0;
    let high = header.words.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (header.words[middle]![0] < word) low = middle;
      else high = middle - 1;
    }
    return low;
  }

  /** Calls `visit` for every word that starts with `prefix`, with the place of its ids. */
  async function each(prefix: string, visit: (word: string, offset: number, size: number) => void): Promise<void> {
    for (let index = blockOf(prefix); index < header.words.length; index++) {
      if (header.words[index]![0] > prefix && !header.words[index]![0].startsWith(prefix)) return;
      let offset = header.words[index]![3];
      for (const [word, size] of await wordBlock(index)) {
        if (word.startsWith(prefix)) visit(word, offset, size);
        offset += size;
      }
    }
  }

  async function find(prefix: string, similar = false): Promise<Set<number>> {
    if (!header.count) return new Set();
    const lists: Array<[number, number]> = [];
    const letters = [...prefix];
    if (letters.length < 3) await each(SHORT + prefix, (word, offset, size) => word === SHORT + prefix && lists.push([offset, size]));
    else if (similar) await each(letters.slice(0, 1).join(''), (word, offset, size) => startsAlmost(word, prefix) && lists.push([offset, size]));
    else await each(prefix, (_word, offset, size) => lists.push([offset, size]));
    const ids = new Set<number>();
    // Neighbours in one read: the lists of a prefix lie next to each other.
    for (let i = 0; i < lists.length; ) {
      let last = i;
      while (last + 1 < lists.length && lists[last + 1]![0] - (lists[last]![0] + lists[last]![1]) < 4096) last++;
      const from = lists[i]![0];
      const bytes = await at(from, lists[last]![0] + lists[last]![1] - from);
      for (; i <= last; i++) for (const id of readIds(bytes.subarray(lists[i]![0] - from, lists[i]![0] - from + lists[i]![1]))) ids.add(id);
    }
    return ids;
  }

  return {
    header,
    find,
    async point(id) {
      let bytes: Uint8Array;
      if (cached) {
        points ??= at(header.points, header.count * POINT_BYTES);
        bytes = (await points).subarray(id * POINT_BYTES);
      } else bytes = await at(header.points + id * POINT_BYTES, POINT_BYTES);
      const x = bytes[0]! * 256 + bytes[1]!;
      const y = bytes[2]! * 256 + bytes[3]!;
      return [west + (x / 65535) * (east - west), south + (y / 65535) * (north - south)];
    },
    async record(id) {
      let index = header.records.findIndex(([first]) => first > id) - 1;
      if (index < 0) index = header.records.length - 1;
      const [first, offset, size] = header.records[index]!;
      let block = blocks.get(index);
      if (!block) {
        block = at(offset, size).then((bytes) => json<StoredRecord[]>(bytes));
        block.catch(() => blocks.delete(index));
        if (blocks.size >= 40) blocks.clear();
        blocks.set(index, block);
      }
      const [kind, name, lng, lat, context, type, also, houses] = (await block)[id - first]!;
      return {
        kind: PLACE_KINDS[kind]!,
        name,
        lng: lng / 1e5,
        lat: lat / 1e5,
        context: context ?? '',
        ...(type ? { type } : {}),
        ...(also ? { also } : {}),
        ...(houses ? { houses } : {}),
      };
    },
  };
}

/** Whether the word starts with the text except for one wrong, missing or additional letter. */
export function startsAlmost(word: string, text: string): boolean {
  let i = 0;
  while (i < text.length && word[i] === text[i]) i++;
  if (i === text.length) return true;
  const rest = text.slice(i + 1);
  return (
    word.startsWith(rest, i + 1) ||
    word.startsWith(text.slice(i), i + 1) ||
    word.startsWith(rest, i) ||
    (word[i] === text[i + 1] && word[i + 1] === text[i] && word.startsWith(text.slice(i + 2), i + 2))
  );
}
