import { createObjectKey, type FileStorage } from './index.js';

/** Logger für Fehler beim Aufräumen: `console` oder ein pino-Logger (`req.log`, `app.log`). */
export type StorageLog = { error: (obj: object, msg?: string) => void } | Pick<Console, 'error'>;

/**
 * Ein Objekt je Datensatz ersetzen (Vorschaubild einer Karte oder Lampe): schreibt das neue Objekt, lässt den Dienst
 * die Referenz in seiner Zeile atomar tauschen (`swap` liefert den bisherigen Schlüssel, z. B. per `SELECT … FOR
 * UPDATE` + `UPDATE` in einer Transaktion) und löscht dann das alte Objekt. Wirft `swap`, wird das neue Objekt wieder
 * gelöscht. Bei gleichzeitigen Uploads löscht so jeder genau das Objekt, das er ersetzt hat; nichts verwaist.
 */
export async function replaceSingleFile(
  storage: FileStorage,
  buffer: Buffer,
  mime: string,
  swap: (newKey: string) => Promise<string | null | undefined>,
  options: { prefix?: string; log?: StorageLog } = {},
): Promise<{ key: string; previous: string | null }> {
  const key = createObjectKey(mime, options.prefix);
  await storage.put(key, buffer, mime);
  let previous: string | null;
  try {
    previous = (await swap(key)) ?? null;
  } catch (err) {
    await storage.deleteObject(key).catch(() => {});
    throw err;
  }
  if (previous && previous !== key) await deleteObjectsAfterCommit(storage, [previous], options.log);
  return { key, previous };
}

/**
 * Objekte nach dem Commit löschen (Konto, Karte oder Lampe endgültig gelöscht): Schlüssel in der Transaktion sammeln,
 * nach dem Commit hier löschen. Fehler brechen nichts ab, sie werden protokolliert (das Objekt bleibt dann als
 * verwaiste Datei liegen und fällt beim nächsten `collectGarbage` weg). Leere und doppelte Schlüssel werden übergangen.
 */
export async function deleteObjectsAfterCommit(
  storage: FileStorage,
  keys: Iterable<string | null | undefined>,
  log: StorageLog = console,
): Promise<{ deleted: number; failed: string[] }> {
  const unique = [...new Set([...keys].filter((k): k is string => typeof k === 'string' && k.length > 0))];
  const failed: string[] = [];
  for (const key of unique) {
    try {
      await storage.deleteObject(key);
    } catch (err) {
      failed.push(key);
      log.error({ key, err: err instanceof Error ? err.message : String(err) }, 'file-storage: object not deleted');
    }
  }
  return { deleted: unique.length - failed.length, failed };
}
