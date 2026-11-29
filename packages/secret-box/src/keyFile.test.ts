import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { createSecretBox } from './index.js';
import { MasterKeyError, createMasterKeyFile, loadMasterKey, masterKeyPath } from './keyFile.js';

const posix = process.platform !== 'win32';
const isCode = (code: string) => (e: unknown) => e instanceof MasterKeyError && e.code === code;

describe('master key file', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'veit-key-'));
  after(() => rmSync(root, { recursive: true, force: true }));

  it('bildet den Pfad aus Option, VEIT_MASTER_KEY_FILE oder STATE_DIR', () => {
    assert.equal(masterKeyPath({ path: '/x/k' }), '/x/k');
    assert.equal(masterKeyPath({ env: { VEIT_MASTER_KEY_FILE: '/y/k', STATE_DIR: '/s' } }), '/y/k');
    assert.equal(masterKeyPath({ env: { STATE_DIR: '/srv/veit/a' } }), path.join('/srv/veit/a', 'keys', 'master.key'));
    assert.throws(() => masterKeyPath({ env: {} }), isCode('master_key.no_path'));
  });

  it('legt einen Schlüssel an, liest ihn und überschreibt ihn nie', () => {
    const stateDir = path.join(root, 'inst');
    const file = createMasterKeyFile({ stateDir });
    const key = loadMasterKey({ stateDir });
    assert.equal(Buffer.from(key, 'base64').length, 32);
    assert.throws(() => createMasterKeyFile({ stateDir }), isCode('master_key.exists'));
    assert.equal(readFileSync(file, 'utf8').trim(), key);
    if (posix) {
      assert.equal(statSync(file).mode & 0o777, 0o600);
      assert.equal(statSync(path.dirname(file)).mode & 0o777, 0o700);
    }
    // Nutzbar mit secret-box
    const box = createSecretBox({ key: () => loadMasterKey({ stateDir }), context: 'test' });
    assert.equal(box.decrypt(box.encrypt('geheim')), 'geheim');
  });

  it('übernimmt einen vorhandenen Wert (Umzug aus der Datenbank)', () => {
    const stateDir = path.join(root, 'umzug');
    createMasterKeyFile({ stateDir, value: '  alter-schluessel\n' });
    assert.equal(loadMasterKey({ stateDir }), 'alter-schluessel');
  });

  it('meldet fehlende und leere Dateien', () => {
    assert.throws(() => loadMasterKey({ stateDir: path.join(root, 'nichts') }), isCode('master_key.missing'));
    const dir = path.join(root, 'leer', 'keys');
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    writeFileSync(path.join(dir, 'master.key'), '\n', { mode: 0o600 });
    assert.throws(() => loadMasterKey({ stateDir: path.join(root, 'leer') }), isCode('master_key.empty'));
  });

  it('lehnt zu offene Rechte ab', { skip: posix ? false : 'keine POSIX-Rechte unter Windows' }, () => {
    const stateDir = path.join(root, 'offen');
    const file = createMasterKeyFile({ stateDir });
    chmodSync(file, 0o644);
    assert.throws(() => loadMasterKey({ stateDir }), isCode('master_key.insecure'));
    assert.doesNotThrow(() => loadMasterKey({ stateDir, skipPermissionCheck: true }));
    chmodSync(file, 0o600);
    chmodSync(path.dirname(file), 0o755);
    assert.throws(() => loadMasterKey({ stateDir }), isCode('master_key.insecure'));
  });
});
