import type { FileHandle } from 'node:fs/promises';
import type { ReadBytes } from '@veit/region-data';

export const fileReader =
  (handle: FileHandle): ReadBytes =>
  async (offset, length) => {
    const { buffer, bytesRead } = await handle.read(new Uint8Array(length), 0, length, offset);
    return buffer.subarray(0, bytesRead);
  };
