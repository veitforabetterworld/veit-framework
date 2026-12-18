# @veit/file-storage

Dateien eines Dienstes auf der Platte, serverseitig. Das Paket schreibt und liest Objekte und stellt fertige Routen
für Upload und Abruf; Tabelle, Besitz und Rechte gehören dem Dienst.

```ts
import { LocalFileStorage, resolveStorageRoot } from '@veit/file-storage';
import { registerFastifyFileRoutes } from '@veit/file-storage/fastify';

const storage = new LocalFileStorage(resolveStorageRoot(join(ROOT, '.data', 'storage')));
await registerFastifyFileRoutes(app, {
  prefix: '/v1',
  storage,
  authorizeUpload: async (req) => requireWrite(req),            // wirft 401/403/404; Ergebnis geht an saveFile
  saveFile: async (scope, row) => insertFileRow({ ...row, ownerId: scope.id }),   // liefert die ID
  loadFile: async (req, id) => fileRowIfReadable(req, id),       // null = 404
});
```

- **Speicher:** `LocalFileStorage(root)` mit `put`, `getStream` (schlägt beim Öffnen fehl, wenn das Objekt fehlt),
  `deleteObject`; Schlüssel außerhalb der Wurzel werden abgelehnt. `resolveStorageRoot(fallback)`:
  `STORAGE_LOCAL_ROOT`, sonst `STATE_DIR/storage` (bleibt über Releases, wird gesichert), sonst `fallback`.
- **Schlüssel:** `createObjectKey(mime)` → `uploads/<uuid>.<ext>`, nie der Originalname. `storageExtensionForMime`.
- **Grenzen:** `allowedMimeFromEnv()` (`STORAGE_ALLOWED_MIME`, sonst Bilder inkl. SVG), `maxUploadBytesFromEnv()`
  (`STORAGE_MAX_BYTES`, sonst 10 MB).
- **`storeFile(storage, { buffer, mime }, insert)`:** schreibt das Objekt, legt die Zeile an und löscht das Objekt
  wieder, wenn das Anlegen fehlschlägt.
- **Routen** (`/fastify`): `POST <prefix>/files` (multipart, Feld `file`) → `{ file_id }`, Fehler `no_file` (400),
  `file_too_large` (413), `unsupported_media_type` (415). `GET <prefix>/files/:id`: `inline` als `file-<id>.<ext>`,
  `Cache-Control: private`; ohne Zugriff 404 (IDs lassen sich nicht erraten). SVG bekommt eine CSP ohne Skripte
  (`sandbox`), damit eine hochgeladene SVG, direkt geöffnet, keinen Code ausführt.

Nicht enthalten: S3 (Plenivo hat einen Treiber, den in Produktion niemand nutzt), Speicher-Kontingente, Aufräumen
verwaister Dateien. Kommen bei Bedarf dazu.
