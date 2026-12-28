/** `node buildTowns.js <list.json> <target>`: one search file with the towns of all regions. */
import { open, readFile, writeFile } from 'node:fs/promises';
import { openPlaceIndex, PLACE_KINDS, type PlaceKind, type PlaceRecord } from '@veit/region-data';
import { writePlaceIndex } from '@veit/region-data/build';
import { fileReader } from './read.js';

const [list, target] = process.argv.slice(2) as [string, string];
const { files, kinds } = JSON.parse(await readFile(list, 'utf8')) as { files: string[]; kinds: PlaceKind[] };
const towns: PlaceRecord[] = [];
const seen = new Set<string>();
for (const file of files) {
  const handle = await open(file);
  const index = await openPlaceIndex(fileReader(handle));
  // Records are in the order of the kinds.
  const end = index.header.kinds[Math.max(...kinds.map((kind) => PLACE_KINDS.indexOf(kind))) + 1] ?? index.header.count;
  for (let id = 0; id < end; id++) {
    const place = await index.record(id);
    const key = `${place.name}|${place.lng.toFixed(2)}|${place.lat.toFixed(2)}`;
    if (!seen.has(key)) towns.push(place);
    seen.add(key);
  }
  await handle.close();
}
await writeFile(target, writePlaceIndex(towns));
