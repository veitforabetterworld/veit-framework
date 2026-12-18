import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve, sep } from 'node:path';
import type { Readable } from 'node:stream';

export * from './imageMetadata.js';
export * from './imageType.js';
export * from './garbageCollection.js';
export * from './objectLifecycle.js';
export * from './storageHealth.js';
export * from './backupFolder.js';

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
  /** Alle Objekte, deren Schlüssel mit `prefix` beginnt (für das Aufräumen, `collectGarbage`). */
  list?(prefix: string): AsyncIterable<StoredObject>;
  /** Größe und Änderungszeit eines Objekts; null, wenn es fehlt. */
  stat?(key: string): Promise<StoredObject | null>;
}

export type StoredObject = { key: string; size: number; mtime: Date };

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

/** MIME-Typ zur Endung eines Schlüssels (`.jpg` → `image/jpeg`); unbekannt → `application/octet-stream`. */
export function mimeFromObjectKey(key: string): string {
  const ext = /\.[a-z0-9]+$/i.exec(key)?.[0].toLowerCase();
  if (ext === '.jpeg') return 'image/jpeg';
  return Object.entries(EXTENSIONS).find(([, e]) => e === ext)?.[0] ?? 'application/octet-stream';
}

/** `<prefix>/<uuid>.<ext>`; Standard-Präfix `uploads`, für Einzelbilder je Objekt z. B. `previews`. */
export function createObjectKey(mime: string, prefix = 'uploads'): string {
  if (!/^[a-z0-9][a-z0-9_-]*(\/[a-z0-9][a-z0-9_-]*)*$/i.test(prefix)) throw new Error('file-storage: invalid key prefix');
  return `${prefix}/${randomUUID()}${storageExtensionForMime(mime)}`;
}

/**
 * Kurzer Versionsteil für URLs (`?v=`): die ersten 12 Hex-Zeichen der UUID im Schlüssel. Jedes neue Objekt bekommt eine
 * neue UUID, damit eine neue URL am langen Browser-Cache vorbei.
 */
export function objectKeyVersion(key: string): string {
  return (/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(key)?.[1] ?? key).replace(/-/g, '').slice(0, 12).toLowerCase();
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

export type StorageRootOptions = {
  /**
   * Eine Wurzel, die auf `/uploads` endet (alte Einstellung `STORAGE_LOCAL_ROOT=./storage/uploads`), eine Ebene höher
   * legen: Die Schlüssel beginnen selbst mit `uploads/`. Für Dienste mit diesem Altbestand (Plenivo).
   */
  legacyUploadsRoot?: boolean;
};

/**
 * Wurzel des lokalen Speichers: `STORAGE_LOCAL_ROOT`, sonst `STATE_DIR/storage` (Deploy mit release.sh; bleibt über
 * Releases erhalten und wird gesichert), sonst `fallback` (lokal, z. B. `<repo>/.data/storage`).
 */
export function resolveStorageRoot(fallback: string, env: NodeJS.ProcessEnv = process.env, options: StorageRootOptions = {}): string {
  const configured = env.STORAGE_LOCAL_ROOT?.trim();
  const stateDir = env.STATE_DIR?.trim();
  const root = resolve(configured || (stateDir ? join(stateDir, 'storage') : fallback));
  if (options.legacyUploadsRoot && basename(root).toLowerCase() === 'uploads') return dirname(root);
  return root;
}

export type StorageDriver = 'local' | 's3';

/** `STORAGE_DRIVER`: `local` (Standard) oder S3-kompatibel (`s3`, `r2`, `minio`). */
export function storageDriverFromEnv(env: NodeJS.ProcessEnv = process.env): StorageDriver {
  const d = (env.STORAGE_DRIVER ?? 'local').trim().toLowerCase();
  return d === 's3' || d === 'r2' || d === 'minio' ? 's3' : 'local';
}

export type S3StorageOptions = {
  bucket: string;
  region: string;
  endpoint?: string;
  /** Standard: an, sobald `endpoint` gesetzt ist (MinIO, R2). */
  forcePathStyle?: boolean;
  credentials?: { accessKeyId: string; secretAccessKey: string };
};

/**
 * S3-Einstellungen aus der Umgebung: `S3_BUCKET` (Pflicht), `S3_REGION` (Standard `auto`), `S3_ENDPOINT`,
 * `S3_FORCE_PATH_STYLE=true`, Schlüssel aus `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY` oder `AWS_*`.
 */
export function s3OptionsFromEnv(env: NodeJS.ProcessEnv = process.env): S3StorageOptions {
  const bucket = env.S3_BUCKET?.trim();
  if (!bucket) throw new Error('file-storage: S3_BUCKET is required when STORAGE_DRIVER is s3');
  const accessKeyId = env.S3_ACCESS_KEY_ID ?? env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY ?? env.AWS_SECRET_ACCESS_KEY;
  const endpoint = env.S3_ENDPOINT?.trim() || undefined;
  const pathStyle = env.S3_FORCE_PATH_STYLE?.trim();
  return {
    bucket,
    region: env.S3_REGION?.trim() || 'auto',
    endpoint,
    forcePathStyle: pathStyle ? pathStyle === 'true' : undefined,
    credentials: accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined,
  };
}

/**
 * Der konfigurierte Speicher: `STORAGE_DRIVER=local` (Standard) → `LocalFileStorage(resolveStorageRoot(fallbackRoot))`,
 * `s3`/`r2`/`minio` → `S3FileStorage` aus `@veit/file-storage/s3` (braucht `@aws-sdk/client-s3`, wird erst beim
 * ersten Zugriff geladen). Fehlt `S3_BUCKET`, wirft der Aufruf sofort.
 */
export function createFileStorageFromEnv(fallbackRoot: string, env: NodeJS.ProcessEnv = process.env, options: StorageRootOptions = {}): FileStorage {
  if (storageDriverFromEnv(env) === 's3') {
    const s3 = s3OptionsFromEnv(env);
    return new LazyFileStorage(async () => new (await import('./s3.js')).S3FileStorage(s3));
  }
  return new LocalFileStorage(resolveStorageRoot(fallbackRoot, env, options));
}

/** Lädt den eigentlichen Speicher beim ersten Zugriff (optionale Abhängigkeit wie `@aws-sdk/client-s3`). */
class LazyFileStorage implements FileStorage {
  private inner: Promise<FileStorage> | null = null;
  constructor(private readonly load: () => Promise<FileStorage>) {}
  private get(): Promise<FileStorage> {
    return (this.inner ??= this.load());
  }
  async put(key: string, body: Buffer, contentType: string) {
    return (await this.get()).put(key, body, contentType);
  }
  async getStream(key: string) {
    return (await this.get()).getStream(key);
  }
  async deleteObject(key: string) {
    return (await this.get()).deleteObject(key);
  }
  async *list(prefix: string): AsyncIterable<StoredObject> {
    const inner = await this.get();
    if (!inner.list) throw new Error('file-storage: list not supported');
    yield* inner.list(prefix);
  }
  async stat(key: string) {
    const inner = await this.get();
    if (!inner.stat) throw new Error('file-storage: stat not supported');
    return inner.stat(key);
  }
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

  async *list(prefix: string): AsyncIterable<StoredObject> {
    const slash = prefix.lastIndexOf('/');
    const dirKey = slash >= 0 ? prefix.slice(0, slash) : '';
    const start = dirKey ? this.pathFor(dirKey) : this.rootDir;
    const walk = async function* (dir: string, rel: string): AsyncGenerator<StoredObject> {
      let entries;
      try {
        entries = await readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const key = rel ? `${rel}/${entry.name}` : entry.name;
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (prefix.startsWith(`${key}/`) || key.startsWith(prefix) || `${key}/`.startsWith(prefix)) yield* walk(full, key);
        } else if (entry.isFile() && key.startsWith(prefix)) {
          const info = await stat(full).catch(() => null);
          if (info) yield { key, size: info.size, mtime: info.mtime };
        }
      }
    };
    yield* walk(start, dirKey);
  }

  async stat(key: string): Promise<StoredObject | null> {
    const info = await stat(this.pathFor(key)).catch(() => null);
    return info?.isFile() ? { key, size: info.size, mtime: info.mtime } : null;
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
