import type { FileStorage } from './index.js';

/** Zeile einer gespeicherten Datei, wie der Dienst sie für das Aufräumen liefert. */
export type GarbageRow<Id> = {
  id: Id;
  storagePath: string;
  fileSize?: number;
  /** Jüngere Zeilen als die Frist bleiben, auch wenn (noch) nichts auf sie verweist (Upload vor dem Speichern). */
  createdAt?: Date;
};

export type CollectGarbageOptions<Id> = {
  storage: FileStorage;
  /** Alle Datei-Zeilen des Dienstes. */
  listRows: () => Promise<Iterable<GarbageRow<Id>>>;
  /** IDs, auf die noch etwas verweist (Einträge, Karten, Rechnungen …). Ohne: Zeilen werden nicht geprüft. */
  referencedIds?: () => Promise<ReadonlySet<Id>>;
  /** Zeile löschen; danach löscht das Paket das Objekt. Pflicht, wenn `referencedIds` gesetzt ist. */
  deleteRow?: (row: GarbageRow<Id>) => Promise<void>;
  /** Nur berichten, nichts löschen. */
  dryRun?: boolean;
  /** Schonfrist in ms für verwaiste Objekte und unreferenzierte Zeilen (Standard 24 h). */
  olderThanMs?: number;
  /** Schlüsselbereich der verwaisten Objekte (Standard `uploads/`). */
  prefix?: string;
  now?: Date;
};

export type GarbageReport<Id> = {
  dryRun: boolean;
  scannedRows: number;
  /** Zeilen ohne Verweis (gelöscht bzw. im Probelauf: würden gelöscht). */
  unreferencedRows: Id[];
  /** Objekte ohne Zeile (gelöscht bzw. würden gelöscht). */
  diskOrphans: string[];
  /** Frei gewordene (bzw. frei werdende) Bytes beider Arten. */
  bytes: number;
};

export const DEFAULT_GC_GRACE_MS = 24 * 60 * 60 * 1000;

/** Schlüssel ohne führendes `uploads/`: Altbestände speichern teils `x` statt `uploads/x`. */
function keyForms(key: string): string[] {
  const k = key.replace(/^\/+/, '');
  return k.startsWith('uploads/') ? [k, k.slice('uploads/'.length)] : [k, `uploads/${k}`];
}

/**
 * Aufräumen des Speichers, z. B. nachts oder per CLI mit `--dry-run`:
 * 1. Zeilen, auf die nichts mehr verweist (`referencedIds`), samt Objekt löschen.
 * 2. Objekte unter `prefix`, zu denen keine Zeile gehört, löschen (braucht `storage.list`). Ein Schlüssel gilt als
 *    bekannt in beiden Formen `uploads/x` und `x`.
 * Beides nur für Dateien älter als die Schonfrist, damit ein laufender Upload nicht wegfällt. Mit `dryRun` steht im
 * Bericht dasselbe, gelöscht wird nichts.
 */
export async function collectGarbage<Id>(options: CollectGarbageOptions<Id>): Promise<GarbageReport<Id>> {
  const dryRun = options.dryRun ?? false;
  const cutoff = (options.now ?? new Date()).getTime() - (options.olderThanMs ?? DEFAULT_GC_GRACE_MS);
  const rows = [...(await options.listRows())];
  const report: GarbageReport<Id> = { dryRun, scannedRows: rows.length, unreferencedRows: [], diskOrphans: [], bytes: 0 };
  const known = new Set<string>();
  for (const row of rows) for (const k of keyForms(row.storagePath)) known.add(k);

  if (options.referencedIds) {
    if (!options.deleteRow && !dryRun) throw new Error('file-storage: collectGarbage needs deleteRow');
    const referenced = await options.referencedIds();
    for (const row of rows) {
      if (referenced.has(row.id)) continue;
      if (row.createdAt && row.createdAt.getTime() > cutoff) continue;
      report.unreferencedRows.push(row.id);
      report.bytes += row.fileSize ?? 0;
      if (dryRun) continue;
      await options.deleteRow!(row);
      await options.storage.deleteObject(row.storagePath).catch(() => {});
    }
  }

  if (options.storage.list) {
    for await (const object of options.storage.list(options.prefix ?? 'uploads/')) {
      if (keyForms(object.key).some((k) => known.has(k))) continue;
      if (object.mtime.getTime() > cutoff) continue;
      report.diskOrphans.push(object.key);
      report.bytes += object.size;
      if (!dryRun) await options.storage.deleteObject(object.key);
    }
  }
  return report;
}
