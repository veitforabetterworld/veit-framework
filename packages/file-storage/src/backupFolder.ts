import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

/**
 * Ordner für eine Datei-Sicherung der App nach der Konvention aus `docs/datenschutz-fristen.md`:
 * `<root>/<kind>-backups/<ISO-Zeit>/` (z. B. `STATE_DIR/storage/preview-backups/2026-12-18T10-00-00-000Z/`). Der
 * tägliche `veit-retention.timer` löscht solche Ordner nach 30 Tagen, der neueste je Art bleibt. Legt den Ordner an.
 */
export async function backupFolder(root: string, kind: string, now: Date = new Date()): Promise<string> {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(kind) || kind.endsWith('-backups')) throw new Error('file-storage: invalid backup kind');
  const dir = join(resolve(root), `${kind}-backups`, now.toISOString().replace(/[:.]/g, '-'));
  await mkdir(dir, { recursive: true });
  return dir;
}
