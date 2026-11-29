import { randomBytes } from 'node:crypto';
import { chmodSync, closeSync, fstatSync, mkdirSync, openSync, readFileSync, statSync, writeSync } from 'node:fs';
import path from 'node:path';

/**
 * Der Hauptschlüssel einer Instanz liegt als Datei in `STATE_DIR/keys/master.key` (Rechte 600, Ordner 700), nicht in
 * der Datenbank und nicht in `.env`. Ein Datenbank-Dump allein ist so wertlos; Backups sichern die Datei getrennt.
 *
 *   const box = createSecretBox({ key: loadMasterKey(), context: 'plenivo-vault' });
 *
 * `loadMasterKey` liest `VEIT_MASTER_KEY_FILE` oder `$STATE_DIR/keys/master.key` und bricht ab, wenn die Datei fehlt,
 * leer ist oder für Gruppe/andere lesbar ist. Unter Windows (Entwicklung) gibt es keine POSIX-Rechte; die Prüfung
 * entfällt dort.
 */

export const MASTER_KEY_FILE_NAME = 'master.key';

export class MasterKeyError extends Error {
  constructor(
    readonly code: 'master_key.no_path' | 'master_key.missing' | 'master_key.empty' | 'master_key.insecure' | 'master_key.exists',
    message: string,
  ) {
    super(message);
    this.name = 'MasterKeyError';
  }
}

export type MasterKeyPathOptions = {
  /** Expliziter Pfad; hat Vorrang vor allem anderen. */
  path?: string;
  /** `STATE_DIR` der Instanz; Standard `process.env.STATE_DIR`. */
  stateDir?: string;
  env?: NodeJS.ProcessEnv;
};

export type LoadMasterKeyOptions = MasterKeyPathOptions & {
  /** Nur für Tests und lokale Entwicklung: Rechte nicht prüfen. */
  skipPermissionCheck?: boolean;
};

/** `path` > `VEIT_MASTER_KEY_FILE` > `<stateDir|STATE_DIR>/keys/master.key`; wirft ohne Angabe. */
export function masterKeyPath(options: MasterKeyPathOptions = {}): string {
  const env = options.env ?? process.env;
  if (options.path) return options.path;
  if (env.VEIT_MASTER_KEY_FILE) return env.VEIT_MASTER_KEY_FILE;
  const stateDir = options.stateDir ?? env.STATE_DIR;
  if (!stateDir) {
    throw new MasterKeyError('master_key.no_path', 'master-key: weder VEIT_MASTER_KEY_FILE noch STATE_DIR gesetzt');
  }
  return path.join(stateDir, 'keys', MASTER_KEY_FILE_NAME);
}

const posix = process.platform !== 'win32';

function assertPrivate(file: string, mode: number, what: string): void {
  if (!posix) return;
  if ((mode & 0o077) !== 0) {
    throw new MasterKeyError(
      'master_key.insecure',
      `master-key: ${what} ${file} hat Rechte ${(mode & 0o777).toString(8)}, erlaubt ist nur der Besitzer (chmod ${what === 'Datei' ? '600' : '700'})`,
    );
  }
}

/** Liest den Hauptschlüssel (getrimmt). Wirft `MasterKeyError`, wenn er fehlt, leer oder zu offen ist. */
export function loadMasterKey(options: LoadMasterKeyOptions = {}): string {
  const file = masterKeyPath(options);
  let fd: number;
  try {
    fd = openSync(file, 'r');
  } catch {
    throw new MasterKeyError('master_key.missing', `master-key: ${file} fehlt oder ist nicht lesbar`);
  }
  try {
    const st = fstatSync(fd);
    if (!st.isFile()) throw new MasterKeyError('master_key.missing', `master-key: ${file} ist keine Datei`);
    if (!options.skipPermissionCheck) {
      assertPrivate(file, st.mode, 'Datei');
      assertPrivate(path.dirname(file), statSync(path.dirname(file)).mode, 'Ordner');
    }
    const key = readFileSync(fd, 'utf8').trim();
    if (key === '') throw new MasterKeyError('master_key.empty', `master-key: ${file} ist leer`);
    return key;
  } finally {
    closeSync(fd);
  }
}

/**
 * Legt einen neuen Hauptschlüssel an (32 Zufallsbytes, base64), Ordner 700, Datei 600. Überschreibt nie: gibt es die
 * Datei schon, wirft es `master_key.exists`. Für die Einrichtung einer Instanz und für Datenmigrationen, die einen
 * Schlüssel aus der Datenbank in die Datei verschieben (dann `value` übergeben).
 */
export function createMasterKeyFile(options: MasterKeyPathOptions & { value?: string } = {}): string {
  const file = masterKeyPath(options);
  const dir = path.dirname(file);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (posix) chmodSync(dir, 0o700);
  const value = (options.value ?? randomBytes(32).toString('base64')).trim();
  if (value === '') throw new MasterKeyError('master_key.empty', 'master-key: leerer Schlüssel');
  let fd: number;
  try {
    fd = openSync(file, 'wx', 0o600);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new MasterKeyError('master_key.exists', `master-key: ${file} existiert schon, wird nicht überschrieben`);
    }
    throw err;
  }
  try {
    writeSync(fd, `${value}\n`);
  } finally {
    closeSync(fd);
  }
  if (posix) chmodSync(file, 0o600);
  return file;
}
