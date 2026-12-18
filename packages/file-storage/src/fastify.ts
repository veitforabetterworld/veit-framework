import multipart from '@fastify/multipart';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  allowedMimeFromEnv,
  contentMatchesMime,
  InvalidImageError,
  maxUploadBytesFromEnv,
  mimeFromObjectKey,
  replaceSingleFile,
  sniffImageMime,
  SNIFFABLE_MIME,
  storageExtensionForMime,
  storageHealth,
  storeFile,
  type FileStorage,
} from './index.js';

/**
 * Upload und Abruf von Dateien als fertige Routen. Der Dienst entscheidet über Rechte und Zeilen, das Paket über
 * Grenzen, Header und Fehler:
 *
 *   await registerFastifyFileRoutes(app, {
 *     prefix: '/v1', storage,
 *     authorizeUpload: async (req) => requireMapWrite(req, Number(req.query.map_id)),   // wirft 401/403/404
 *     saveFile: async (scope, row) => insertRow({ ...row, mapId: scope.map.id }),         // liefert die ID
 *     loadFile: async (req, id) => readableFileRow(req, id),                               // null = 404
 *   });
 *
 * - `POST <prefix>/files` (multipart, Feld `file`): `{ file_id }`. 400 `no_file`, 413 `file_too_large`,
 *   415 `unsupported_media_type`. Erlaubt sind `allowedMime` (Standard `STORAGE_ALLOWED_MIME` bzw. Bilder) bis
 *   `maxBytes` (Standard `STORAGE_MAX_BYTES` bzw. 10 MB).
 * - `GET <prefix>/files/:id`: die Datei, `inline` unter `file-<id>.<ext>`, `Cache-Control: private`. Ohne Zugriff wie
 *   nicht vorhanden 404 `not_found`, damit sich IDs nicht erraten lassen. SVG bekommt eine CSP ohne Skripte
 *   (`sandbox`), damit eine hochgeladene SVG, direkt geöffnet, keinen Code im Dienst ausführt.
 *
 * Reihenfolge beim Upload: Rechte → MIME/Größe → `verifyMagic` → `transform` → `beforeStore` → Objekt + `saveFile`.
 * Passt der Inhalt nicht (`verifyMagic`) oder wirft `transform` einen `InvalidImageError`: 415 `invalid_file`.
 */
export type StoredFileRow = { storagePath: string; mimeType: string };

export type FastifyFileRoutesOptions<Scope, Row extends StoredFileRow = StoredFileRow> = {
  prefix: string;
  storage: FileStorage;
  allowedMime?: ReadonlySet<string>;
  maxBytes?: number;
  /** Rechte für den Upload; wirft für Fehler (z. B. HttpError des Dienstes). Das Ergebnis geht an `saveFile`. */
  authorizeUpload: (req: FastifyRequest) => Promise<Scope>;
  /** Zeile anlegen; liefert die ID der Datei. Schlägt es fehl, löscht das Paket das schon geschriebene Objekt. */
  saveFile: (scope: Scope, row: { storagePath: string; mimeType: string; fileSize: number }, req: FastifyRequest) => Promise<string | number>;
  /** Zeile einer Datei, wenn die Anfrage sie sehen darf; sonst null. */
  loadFile: (req: FastifyRequest, id: string) => Promise<Row | null>;
  /**
   * Inhalt gegen den angegebenen MIME-Typ prüfen (Magic Bytes, `sniffImageMime`): `true` für alle erkennbaren Typen
   * (JPEG, PNG, GIF, WebP, PDF, SVG) oder nur die genannten. Standard aus.
   */
  verifyMagic?: boolean | ReadonlySet<string>;
  /**
   * Inhalt vor dem Speichern umbauen, z. B. `stripImageMetadata` oder `compressImage` aus `/image`. Liefert den neuen
   * Inhalt (gleicher MIME-Typ) oder `{ buffer, mime }`. Größe und MIME der Zeile kommen aus dem Ergebnis.
   */
  transform?: (buffer: Buffer, mime: string) => Buffer | { buffer: Buffer; mime: string } | Promise<Buffer | { buffer: Buffer; mime: string }>;
  /** Kontingent o. Ä. mit der zu speichernden Größe; wirft zum Ablehnen (Fehler des Dienstes, z. B. 413). */
  beforeStore?: (scope: Scope, bytes: number, req: FastifyRequest) => Promise<void> | void;
  /** `Cache-Control` beim Abruf; Standard `private, max-age=3600`. */
  cacheControl?: (row: Row) => string;
};

const SVG_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";

function fail(reply: FastifyReply, status: number, code: string) {
  return reply.status(status).send({ error: code, code });
}

function magicSet(option: boolean | ReadonlySet<string> | undefined): ReadonlySet<string> {
  if (!option) return new Set();
  return option === true ? SNIFFABLE_MIME : option;
}

export async function registerFastifyFileRoutes<Scope, Row extends StoredFileRow = StoredFileRow>(
  app: FastifyInstance,
  options: FastifyFileRoutesOptions<Scope, Row>,
): Promise<void> {
  const verify = magicSet(options.verifyMagic);
  const allowed = options.allowedMime ?? allowedMimeFromEnv();
  const maxBytes = options.maxBytes ?? maxUploadBytesFromEnv();

  await app.register(async (scope) => {
    await scope.register(multipart, { limits: { fileSize: maxBytes, files: 1, fields: 0 } });

    scope.post(`${options.prefix}/files`, async (req, reply) => {
      const access = await options.authorizeUpload(req);
      const data = await req.file();
      if (!data) return fail(reply, 400, 'no_file');
      const mime = (data.mimetype || 'application/octet-stream').toLowerCase();
      if (!allowed.has(mime)) {
        data.file.resume();
        return fail(reply, 415, 'unsupported_media_type');
      }
      let buffer: Buffer;
      try {
        buffer = await data.toBuffer();
      } catch (err) {
        if ((err as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') return fail(reply, 413, 'file_too_large');
        throw err;
      }
      if (buffer.length > maxBytes || data.file.truncated) return fail(reply, 413, 'file_too_large');
      if (verify.has(mime) && !contentMatchesMime(buffer, mime)) return fail(reply, 415, 'invalid_file');
      let file = { buffer, mime };
      if (options.transform) {
        try {
          const out = await options.transform(buffer, mime);
          file = Buffer.isBuffer(out) ? { buffer: out, mime } : { buffer: out.buffer, mime: out.mime.toLowerCase() };
        } catch (err) {
          if (err instanceof InvalidImageError) return fail(reply, 415, 'invalid_file');
          throw err;
        }
      }
      await options.beforeStore?.(access, file.buffer.length, req);
      const id = await storeFile(options.storage, file, (row) => options.saveFile(access, row, req));
      req.log.info({ bytes: file.buffer.length }, 'upload');
      return reply.send({ file_id: id });
    });

    scope.get(`${options.prefix}/files/:id`, async (req, reply) => {
      const id = (req.params as { id: string }).id;
      if (!/^[0-9]{1,18}$/.test(id)) return fail(reply, 404, 'not_found');
      const row = await options.loadFile(req, id);
      if (!row) return fail(reply, 404, 'not_found');
      let stream;
      try {
        stream = await options.storage.getStream(row.storagePath);
      } catch {
        return fail(reply, 404, 'not_found');
      }
      void reply.header('Content-Type', row.mimeType);
      void reply.header('Content-Disposition', `inline; filename="file-${id}${storageExtensionForMime(row.mimeType)}"`);
      void reply.header('Cache-Control', options.cacheControl?.(row) ?? 'private, max-age=3600');
      void reply.header('X-Content-Type-Options', 'nosniff');
      if (row.mimeType.toLowerCase() === 'image/svg+xml') void reply.header('Content-Security-Policy', SVG_CSP);
      return reply.send(stream);
    });
  });
}

/** MIME-Typen, die `registerFastifyRawImageRoute` annimmt (nach Magic Bytes). */
export const RAW_IMAGE_MIME: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Kleinere Bilder sind kein echtes Vorschaubild (leerer Canvas, abgeschnittener Upload). */
export const RAW_IMAGE_MIN_BYTES = 64;

export type FastifyRawImageRouteOptions<Scope> = {
  /** Pfad mit Parametern, z. B. `/v1/maps/:id/preview`; registriert `PUT` und `GET`. */
  path: string;
  storage: FileStorage;
  /** Höchstgröße des Bodys; größere Anfragen beantwortet Fastify mit 413. */
  maxBytes: number;
  /** Schlüsselpräfix der Objekte (Standard `previews`). */
  keyPrefix?: string;
  /** Schreibrecht für den Upload; wirft für Fehler. Das Ergebnis geht an `replace` und `respond`. */
  authorize: (req: FastifyRequest) => Promise<Scope>;
  /** Neuen Schlüssel in der Zeile setzen und den bisherigen liefern, atomar (siehe `replaceSingleFile`). */
  replace: (scope: Scope, newKey: string, req: FastifyRequest) => Promise<string | null | undefined>;
  /** Antwort auf den Upload (z. B. `{ previewUrl }`); Standard 204 ohne Inhalt. */
  respond?: (scope: Scope, key: string, req: FastifyRequest) => unknown;
  /** Schlüssel des Bilds, wenn die Anfrage es sehen darf; sonst null (404). */
  load: (req: FastifyRequest) => Promise<string | null | undefined>;
  /** `Cache-Control` beim Abruf; Standard `private, max-age=86400` (die URL trägt eine Version, `objectKeyVersion`). */
  cacheControl?: (req: FastifyRequest, key: string) => string;
};

/**
 * Ein Bild je Datensatz als roher Upload (Vorschaubilder von Karten und Lampen, vom Browser gerendert):
 * - `PUT <path>`: Body ist das Bild (jeder Content-Type, der zählt nicht), höchstens `maxBytes`. Der Typ kommt aus den
 *   Magic Bytes (JPEG, PNG, WebP); sonst oder unter 64 Bytes 415 `invalid_image`. Ersetzt das bisherige Bild über
 *   `replaceSingleFile` und löscht dessen Objekt.
 * - `GET <path>`: das Bild mit `Cache-Control` aus `cacheControl`, `X-Content-Type-Options: nosniff`; ohne Bild oder
 *   Zugriff 404 `not_found`.
 * Weitere Abrufwege (öffentliche Einbettung) sendet der Dienst mit `sendStoredObject`.
 */
export async function registerFastifyRawImageRoute<Scope>(app: FastifyInstance, options: FastifyRawImageRouteOptions<Scope>): Promise<void> {
  await app.register(async (scope) => {
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser('*', { parseAs: 'buffer', bodyLimit: options.maxBytes }, (_req, body, done) => done(null, body));

    scope.put(options.path, async (req, reply) => {
      const access = await options.authorize(req);
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length < RAW_IMAGE_MIN_BYTES) return fail(reply, 415, 'invalid_image');
      const mime = sniffImageMime(body);
      if (!mime || !RAW_IMAGE_MIME.has(mime)) return fail(reply, 415, 'invalid_image');
      const { key } = await replaceSingleFile(options.storage, body, mime, (newKey) => options.replace(access, newKey, req), {
        prefix: options.keyPrefix ?? 'previews',
        log: req.log,
      });
      req.log.info({ bytes: body.length }, 'image upload');
      if (!options.respond) return reply.status(204).send();
      return reply.send(await options.respond(access, key, req));
    });

    scope.get(options.path, async (req, reply) => {
      const key = await options.load(req);
      if (!key) return fail(reply, 404, 'not_found');
      return sendStoredObject(reply, options.storage, key, options.cacheControl?.(req, key) ?? 'private, max-age=86400');
    });
  });
}

/**
 * Ein Objekt senden: MIME aus der Endung des Schlüssels, `Cache-Control` wie angegeben, `nosniff`, SVG mit CSP ohne
 * Skripte. Fehlt das Objekt, 404 `not_found`.
 */
export async function sendStoredObject(reply: FastifyReply, storage: FileStorage, key: string, cacheControl: string) {
  let stream;
  try {
    stream = await storage.getStream(key);
  } catch {
    return fail(reply, 404, 'not_found');
  }
  const mime = mimeFromObjectKey(key);
  void reply.header('Content-Type', mime);
  void reply.header('Cache-Control', cacheControl);
  void reply.header('X-Content-Type-Options', 'nosniff');
  if (mime === 'image/svg+xml') void reply.header('Content-Security-Policy', SVG_CSP);
  return reply.send(stream);
}

/**
 * Prüfung für `registerHealthRoutes({ checks: { storage: storageHealthCheck(root) } })` aus `@veit/node-server`:
 * wirft, wenn die Speicherwurzel nicht schreibbar oder die Platte voll ist (`/health/ready` → 503). Unter 512 MiB frei
 * nur eine Warnung im Log (`log`), damit ein Release nicht daran scheitert.
 */
export function storageHealthCheck(root: string, log?: { warn: (obj: object, msg?: string) => void }): () => Promise<{ freeBytes: number | null }> {
  return async () => {
    const health = await storageHealth(root);
    if (!health.writable) throw new Error('storage not writable');
    if (!health.ok) throw new Error('storage full or unreadable');
    if (health.low) log?.warn({ path: health.path, freeBytes: health.freeBytes }, 'storage: low disk space');
    return { freeBytes: health.freeBytes };
  };
}
