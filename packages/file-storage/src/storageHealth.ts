import { constants } from 'node:fs';
import { access, mkdir, statfs } from 'node:fs/promises';
import { resolve } from 'node:path';

/** Unter dieser Grenze meldet `storageHealth` `low: true` (Warnung, kein Ausfall). */
export const STORAGE_LOW_FREE_BYTES = 512 * 1024 * 1024;

export type StorageHealth = {
  /** Schreibbar und noch Platz frei. */
  ok: boolean;
  path: string;
  writable: boolean;
  freeBytes: number | null;
  totalBytes: number | null;
  /** Weniger als 512 MiB frei. */
  low: boolean;
};

/**
 * Freier Platz und Schreibrecht der lokalen Speicherwurzel (legt sie an, wenn sie fehlt). Für `/health/ready` siehe
 * `storageHealthCheck` aus `@veit/file-storage/fastify`.
 */
export async function storageHealth(root: string): Promise<StorageHealth> {
  const path = resolve(root);
  let writable = false;
  try {
    await mkdir(path, { recursive: true });
    await access(path, constants.W_OK);
    writable = true;
  } catch {
    writable = false;
  }
  try {
    const stats = await statfs(path);
    const freeBytes = Number(stats.bavail) * Number(stats.bsize);
    const totalBytes = Number(stats.blocks) * Number(stats.bsize);
    return { ok: writable && freeBytes > 0, path, writable, freeBytes, totalBytes, low: freeBytes < STORAGE_LOW_FREE_BYTES };
  } catch {
    return { ok: false, path, writable, freeBytes: null, totalBytes: null, low: true };
  }
}
