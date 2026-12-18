import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import type { Readable } from 'node:stream';

/**
 * Dateispeicher für Dienste: Objekte unter einem Schlüssel `uploads/<uuid>.<ext>` (kein Originalname, kein Datum).
 * Die Datenbank-Zeile (Pfad, MIME, Größe, Besitz) gehört dem Dienst; das Paket kennt keine Tabellen.
 */
export interface FileStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Öffnet das Objekt; fehlt es, schlägt der Aufruf fehl (nicht erst beim Senden). */
  getStream(key: string): Promise<Readable>;
  /** Löscht das Objekt; fehlt es, passiert nichts. */
  deleteObject(key: string): Promise<void>;
}

/** Bilder; PDF nur, wenn der Dienst es ausdrücklich erlaubt (`allowedMime`). */
export const DEFAULT_ALLOWED_MIME: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml']);

export const DEFAULT_MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const EXTENSIONS: Record<string, string> = {
  'image/svg+xml': '.svg',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

export function storageExtensionForMime(mime: string): string {
  return EXTENSIONS[mime.toLowerCase()] ?? '';
}

export function createObjectKey(mime: string): string {
  return `uploads/${randomUUID()}${storageExtensionForMime(mime)}`;
}

/** Erlaubte MIME-Typen aus `STORAGE_ALLOWED_MIME` (Komma-Liste), sonst `fallback`. */
export function allowedMimeFromEnv(fallback: ReadonlySet<string> = DEFAULT_ALLOWED_MIME, env: NodeJS.ProcessEnv = process.env): ReadonlySet<string> {
  const raw = env.STORAGE_ALLOWED_MIME?.trim();
  if (!raw) return fallback;
  return new Set(raw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
}

/** Höchstgröße aus `STORAGE_MAX_BYTES`, sonst 10 MB. */
export function maxUploadBytesFromEnv(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.STORAGE_MAX_BYTES ?? DEFAULT_MAX_UPLOAD_BYTES);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_MAX_UPLOAD_BYTES;
}

/**
 * Wurzel des lokalen Speichers: `STORAGE_LOCAL_ROOT`, sonst `STATE_DIR/storage` (Deploy mit release.sh; bleibt über
 * Releases erhalten und wird gesichert), sonst `fallback` (lokal, z. B. `<repo>/.data/storage`).
 */
export function resolveStorageRoot(fallback: string, env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.STORAGE_LOCAL_ROOT?.trim();
  if (configured) return resolve(configured);
  const stateDir = env.STATE_DIR?.trim();
  return resolve(stateDir ? join(stateDir, 'storage') : fallback);
}

export class LocalFileStorage implements FileStorage {
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = resolve(rootDir);
  }

  /** Absoluter Pfad; Schlüssel, die aus der Wurzel herausführen (`..`, absolut), werden abgelehnt. */
  pathFor(key: string): string {
    const full = resolve(this.rootDir, key);
    if (!full.startsWith(this.rootDir + sep)) throw new Error('file-storage: key outside storage root');
    return full;
  }

  async put(key: string, body: Buffer, _contentType?: string): Promise<void> {
    const path = this.pathFor(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
  }

  async getStream(key: string): Promise<Readable> {
    const stream = createReadStream(this.pathFor(key));
    await new Promise<void>((ok, fail) => {
      stream.once('open', () => ok());
      stream.once('error', fail);
    });
    return stream;
  }

  async deleteObject(key: string): Promise<void> {
    await unlink(this.pathFor(key)).catch(() => {});
  }
}

/**
 * Objekt schreiben und Zeile anlegen. Schlägt `insert` fehl oder liefert keine ID, wird das Objekt wieder gelöscht,
 * damit nichts verwaist.
 */
export async function storeFile<Id>(
  storage: FileStorage,
  file: { buffer: Buffer; mime: string },
  insert: (row: { storagePath: string; mimeType: string; fileSize: number }) => Promise<Id | null | undefined>,
): Promise<Id> {
  const key = createObjectKey(file.mime);
  await storage.put(key, file.buffer, file.mime);
  try {
    const id = await insert({ storagePath: key, mimeType: file.mime, fileSize: file.buffer.length });
    if (id == null) throw new Error('file-storage: insert returned no id');
    return id;
  } catch (err) {
    await storage.deleteObject(key).catch(() => {});
    throw err;
  }
}
