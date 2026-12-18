# @veit/file-storage

Dateien eines Dienstes, serverseitig: Objekte auf der Platte oder in S3, fertige Routen für Upload und Abruf,
Bildprüfung, Vorschaubilder je Datensatz und Aufräumen. Tabelle, Besitz und Rechte gehören dem Dienst; das Paket kennt
keine Tabellen.

```ts
import { createFileStorageFromEnv, stripImageMetadata } from '@veit/file-storage';
import { registerFastifyFileRoutes, storageHealthCheck } from '@veit/file-storage/fastify';

const storage = createFileStorageFromEnv(join(ROOT, '.data', 'storage'));
await registerFastifyFileRoutes(app, {
  prefix: '/v1',
  storage,
  authorizeUpload: async (req) => requireWrite(req),            // wirft 401/403/404; Ergebnis geht an saveFile
  saveFile: async (scope, row) => insertFileRow({ ...row, ownerId: scope.id }),   // liefert die ID
  loadFile: async (req, id) => fileRowIfReadable(req, id),       // null = 404
  verifyMagic: true,                                             // Inhalt muss zum MIME-Typ passen
  transform: stripImageMetadata,                                 // GPS & Co. aus Fotos entfernen
  beforeStore: (scope, bytes) => assertQuota(scope.orgId, bytes), // wirft zum Ablehnen
});
registerHealthRoutes(app, { checks: { storage: storageHealthCheck(resolveStorageRoot(fallback)) } });
```

## Bausteine

| Baustein | Wofür | Wer nutzt es |
|---|---|---|
| `LocalFileStorage(root)` | `put`, `getStream` (schlägt beim Öffnen fehl), `deleteObject`, `list(prefix)`, `stat(key)`; Schlüssel außerhalb der Wurzel abgelehnt | alle |
| `resolveStorageRoot(fallback, env?, { legacyUploadsRoot })` | `STORAGE_LOCAL_ROOT`, sonst `STATE_DIR/storage`, sonst `fallback`; mit `legacyUploadsRoot` wird eine Wurzel `…/uploads` eine Ebene höher gelegt | alle; `legacyUploadsRoot` Plenivo |
| `createFileStorageFromEnv(fallback, env?, opts?)` | `STORAGE_DRIVER=local` (Standard) oder `s3`/`r2`/`minio` → S3 (lädt `/s3` erst beim ersten Zugriff) | alle |
| `S3FileStorage` (`/s3`) | S3, R2, MinIO; Env `S3_BUCKET`, `S3_REGION` (`auto`), `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE`, `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY` bzw. `AWS_*` | Plenivo (optional) |
| `createObjectKey(mime, prefix = 'uploads')`, `mimeFromObjectKey`, `objectKeyVersion` | `<prefix>/<uuid>.<ext>`, nie der Originalname; Version für `?v=` in URLs | alle |
| `allowedMimeFromEnv`, `maxUploadBytesFromEnv` | `STORAGE_ALLOWED_MIME` (sonst Bilder inkl. SVG), `STORAGE_MAX_BYTES` (sonst 10 MB) | alle |
| `storeFile(storage, file, insert)` | Objekt schreiben, Zeile anlegen; schlägt das fehl, wird das Objekt gelöscht | alle |
| `sniffImageMime(buf)`, `contentMatchesMime` | Typ nach Magic Bytes: JPEG, PNG, GIF, WebP, PDF, SVG | alle |
| `stripImageMetadata(buf, mime)`, `metadataStrippingStorage(inner)` | EXIF/GPS, XMP, IPTC, Text-Chunks aus JPEG/PNG/WebP entfernen, ohne Neukodierung; Ausrichtung und ICC bleiben; kaputte Bilder → `InvalidImageError` | Mapvesa (Fotos) |
| `compressImage(buf, mime, { maxEdge, quality })` (`/image`) | nach EXIF drehen, längste Kante 2048 px, JPEG q80 (mozjpeg); braucht `sharp` | Plenivo (Belege) |
| `replaceSingleFile(storage, buf, mime, swap)` | ein Objekt je Datensatz ersetzen: neues schreiben, Referenz atomar tauschen, altes löschen (bzw. neues bei Fehler) | Mapvesa, lampdesigner (Vorschaubilder) |
| `deleteObjectsAfterCommit(storage, keys, log)` | Schlüssel in der Transaktion sammeln, nach dem Commit löschen; Fehler nur protokolliert | Mapvesa (Löschen), Plenivo |
| `collectGarbage({ storage, listRows, referencedIds, deleteRow, dryRun, olderThanMs })` | unreferenzierte Zeilen und verwaiste Objekte löschen, Schonfrist 24 h, echter Probelauf; Schlüssel `uploads/x` und `x` | Plenivo, später alle |
| `storageHealth(root)` | freier Platz, Schreibrecht, `low` unter 512 MiB | alle |
| `backupFolder(root, kind)` | `<root>/<kind>-backups/<ISO-Zeit>/` nach `docs/datenschutz-fristen.md` (30 Tage, neueste bleibt) | lampdesigner (Vorschau-Sicherung) |
| `registerFastifyFileRoutes` (`/fastify`) | `POST <prefix>/files`, `GET <prefix>/files/:id`; Optionen `verifyMagic`, `transform`, `beforeStore`, `cacheControl` | Mapvesa, Plenivo |
| `registerFastifyRawImageRoute` (`/fastify`) | `PUT`/`GET <path>`: rohes Bild je Datensatz (JPEG/PNG/WebP nach Magic Bytes, ≥ 64 Bytes, `maxBytes`) | Mapvesa, lampdesigner |
| `sendStoredObject` (`/fastify`) | ein Objekt senden (MIME aus der Endung, `nosniff`, SVG mit CSP) für eigene Abrufwege | Mapvesa (Einbettung) |
| `storageHealthCheck(root, log?)` (`/fastify`) | Prüfung für `registerHealthRoutes({ checks })`: wirft, wenn nicht schreibbar oder voll; unter 512 MiB nur Warnung | alle |

## Routen

- `POST <prefix>/files` (multipart, Feld `file`) → `{ file_id }`. Fehler `no_file` (400), `file_too_large` (413),
  `unsupported_media_type` (415), `invalid_file` (415: Inhalt passt nicht zu `verifyMagic` oder `transform` wirft
  `InvalidImageError`). Reihenfolge: Rechte → MIME/Größe → `verifyMagic` → `transform` → `beforeStore(scope, bytes)` →
  Objekt + `saveFile` (bekommt Größe und MIME nach `transform`).
- `GET <prefix>/files/:id`: `inline` als `file-<id>.<ext>`, `Cache-Control` aus `cacheControl(row)` (Standard
  `private, max-age=3600`), `nosniff`; ohne Zugriff 404 (IDs lassen sich nicht erraten). SVG bekommt eine CSP ohne
  Skripte (`sandbox`).
- `registerFastifyRawImageRoute({ path, storage, maxBytes, authorize, replace, load, respond?, cacheControl?,
  keyPrefix? })`: `PUT <path>` (Body = Bild, Content-Type zählt nicht; 415 `invalid_image`, 413 über `maxBytes`) →
  `respond(scope, key)` oder 204; `GET <path>` → Bild (Standard `private, max-age=86400`), sonst 404 `not_found`.
  Schlüssel `previews/<uuid>.<ext>`.

## Abhängigkeiten

`@fastify/multipart`; optionale Peers `fastify` (für `/fastify`), `@aws-sdk/client-s3` (für `/s3` bzw.
`STORAGE_DRIVER=s3`), `sharp` (für `/image`). Wer `/s3` oder `/image` nicht importiert, braucht sie nicht.

Nicht enthalten: Kontingente (nur der Haken `beforeStore`), Umzug alter Plenivo-Pfade (`legacy-locations`, bleibt in
Plenivo), Sicherung und Wiederherstellung samt Zuordnung (bleibt im Dienst, nur der Ordner kommt von `backupFolder`).
