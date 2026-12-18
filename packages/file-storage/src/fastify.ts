import multipart from '@fastify/multipart';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  allowedMimeFromEnv,
  maxUploadBytesFromEnv,
  storageExtensionForMime,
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
 */
export type FastifyFileRoutesOptions<Scope> = {
  prefix: string;
  storage: FileStorage;
  allowedMime?: ReadonlySet<string>;
  maxBytes?: number;
  /** Rechte für den Upload; wirft für Fehler (z. B. HttpError des Dienstes). Das Ergebnis geht an `saveFile`. */
  authorizeUpload: (req: FastifyRequest) => Promise<Scope>;
  /** Zeile anlegen; liefert die ID der Datei. Schlägt es fehl, löscht das Paket das schon geschriebene Objekt. */
  saveFile: (scope: Scope, row: { storagePath: string; mimeType: string; fileSize: number }, req: FastifyRequest) => Promise<string | number>;
  /** Zeile einer Datei, wenn die Anfrage sie sehen darf; sonst null. */
  loadFile: (req: FastifyRequest, id: string) => Promise<{ storagePath: string; mimeType: string } | null>;
};

const SVG_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";

function fail(reply: FastifyReply, status: number, code: string) {
  return reply.status(status).send({ error: code, code });
}

export async function registerFastifyFileRoutes<Scope>(app: FastifyInstance, options: FastifyFileRoutesOptions<Scope>): Promise<void> {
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
      const id = await storeFile(options.storage, { buffer, mime }, (row) => options.saveFile(access, row, req));
      req.log.info({ bytes: buffer.length }, 'upload');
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
      void reply.header('Cache-Control', 'private, max-age=3600');
      if (row.mimeType.toLowerCase() === 'image/svg+xml') void reply.header('Content-Security-Policy', SVG_CSP);
      return reply.send(stream);
    });
  });
}
