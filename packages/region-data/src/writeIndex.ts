import { deflateSync } from 'fflate';
import { MAGIC, PLACE_KINDS, POINT_BYTES, SHORT, type PlaceIndexHeader, type PlaceRecord, type StoredRecord } from './placeIndex.js';
import { words } from './text.js';

const RECORD_BLOCK = 48 * 1024;
const WORDS_PER_BLOCK = 256;
const SHORT_LIST = 400;

const encoder = new TextEncoder();
const pack = (value: unknown) => deflateSync(encoder.encode(JSON.stringify(value)), { level: 9 });
const e5 = (degrees: number) => Math.round(degrees * 1e5);

function stored(place: PlaceRecord): StoredRecord {
  const record: StoredRecord = [PLACE_KINDS.indexOf(place.kind), place.name, e5(place.lng), e5(place.lat), place.context, place.type ?? 0, place.also?.length ? place.also : 0, place.houses];
  while (!record[record.length - 1]) record.pop();
  return record;
}

/** All words a place is found by: its names and where it is. */
export const placeWords = (place: Pick<PlaceRecord, 'name' | 'context' | 'also'>): Set<string> => new Set(words([place.name, ...(place.also ?? []), place.context].join(' ')));

/** Ids are written as distances, small numbers in one byte. */
class Ids {
  private bytes = new Uint8Array(4);
  private length = 0;
  private last = -1;
  count = 0;
  add(id: number): void {
    let value = id - this.last - 1;
    this.last = id;
    this.count++;
    do {
      if (this.length === this.bytes.length) {
        const more = new Uint8Array(this.length * 2);
        more.set(this.bytes);
        this.bytes = more;
      }
      this.bytes[this.length++] = value > 127 ? (value & 127) | 128 : value;
      value = Math.floor(value / 128);
    } while (value);
  }
  get list(): Uint8Array {
    return this.bytes.subarray(0, this.length);
  }
}

/** Index file of a region. Within a kind, places keep their order, so sort the more important ones first. */
export function writePlaceIndex(places: readonly PlaceRecord[]): Uint8Array {
  const order = places.map((place, i) => ({ place, i, kind: PLACE_KINDS.indexOf(place.kind) })).sort((a, b) => a.kind - b.kind || a.i - b.i);
  let [west, south, east, north] = [180, 90, -180, -90];
  for (const { lng, lat } of places) {
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  const chunks: Uint8Array[] = [];
  let length = 0;
  const append = (bytes: Uint8Array): number => {
    chunks.push(bytes);
    length += bytes.length;
    return length - bytes.length;
  };

  const points = new Uint8Array(order.length * POINT_BYTES);
  const index = new Map<string, Ids>();
  const list = (word: string) => {
    let ids = index.get(word);
    if (!ids) index.set(word, (ids = new Ids()));
    return ids;
  };
  const records: PlaceIndexHeader['records'] = [];
  let block: string[] = [];
  let blockSize = 0;
  const flush = (next: number) => {
    if (!block.length) return;
    const bytes = deflateSync(encoder.encode(`[${block.join()}]`), { level: 9 });
    records.push([next - block.length, append(bytes), bytes.length]);
    block = [];
    blockSize = 0;
  };
  order.forEach(({ place }, id) => {
    const x = Math.round(((place.lng - west) / (east - west || 1)) * 65535);
    const y = Math.round(((place.lat - south) / (north - south || 1)) * 65535);
    points.set([x >> 8, x & 255, y >> 8, y & 255], id * POINT_BYTES);
    const all = placeWords(place);
    for (const word of all) list(word).add(id);
    const short = new Set(words([place.name, ...(place.also ?? [])].join(' ')).flatMap((word) => [[...word].slice(0, 1).join(''), [...word].slice(0, 2).join('')]));
    for (const word of short) {
      const ids = list(SHORT + word);
      if (ids.count < SHORT_LIST) ids.add(id);
    }
    const line = JSON.stringify(stored(place));
    block.push(line);
    blockSize += line.length;
    if (blockSize > RECORD_BLOCK) flush(id + 1);
  });
  flush(order.length);
  const pointsAt = append(points);

  const sorted = [...index.keys()].sort((a, b) => (a < b ? -1 : 1));
  const wordBlocks: PlaceIndexHeader['words'] = [];
  for (let i = 0; i < sorted.length; i += WORDS_PER_BLOCK) {
    const part = sorted.slice(i, i + WORDS_PER_BLOCK);
    const ids = length;
    for (const word of part) append(index.get(word)!.list);
    const bytes = pack(part.map((word) => [word, index.get(word)!.list.length]));
    wordBlocks.push([part[0]!, append(bytes), bytes.length, ids]);
  }
  const header: PlaceIndexHeader = {
    version: 1,
    count: order.length,
    bounds: [west, south, east, north],
    kinds: PLACE_KINDS.map((_, kind) => order.findIndex((entry) => entry.kind >= kind)).map((first) => (first < 0 ? order.length : first)),
    points: pointsAt,
    records,
    words: wordBlocks,
  };
  const head = pack(header);
  const file = new Uint8Array(8 + head.length + length);
  file.set(encoder.encode(MAGIC));
  new DataView(file.buffer).setUint32(4, head.length);
  file.set(head, 8);
  let at = 8 + head.length;
  for (const chunk of chunks) {
    file.set(chunk, at);
    at += chunk.length;
  }
  return file;
}
