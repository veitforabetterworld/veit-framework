/** `node buildPlaces.js <region.pmtiles> <target>`: search file of a region. */
import { open, writeFile } from 'node:fs/promises';
import { collectPlaces, writePlaceIndex } from '@veit/region-data/build';
import { fileReader } from './read.js';

const [map, target] = process.argv.slice(2) as [string, string];
const handle = await open(map);
await writeFile(target, writePlaceIndex(await collectPlaces(fileReader(handle))));
await handle.close();
