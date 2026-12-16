import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { flattenCatalog } from '../i18n-sync.mjs';

const SCRIPT = fileURLToPath(new URL('../i18n-sync.mjs', import.meta.url));

function write(root, file, content) {
  const full = path.join(root, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

/** Startet das Skript im Ordner `cwd`; Ergebnis mit Exitcode und Ausgaben. */
function run(cwd, args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], {
      cwd,
      env: { PATH: process.env.PATH, ...env },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

describe('i18n-sync', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'veit-i18n-sync-'));
  const requests = [];
  let status = 200;
  let server;
  let url;

  before(async () => {
    // App wie in den Projekten: de.ts mit Bereichsdatei ohne Endung, en.ts mit Typ-Import; dazu verschachteltes JSON.
    write(root, 'apps/web/src/i18n/areas/home.de.ts', "export const homeDe = { homeTitle: 'Start' } as const;\n");
    write(
      root,
      'apps/web/src/i18n/de.ts',
      "import { homeDe } from './areas/home.de';\nexport const de = { ...homeDe, hello: 'Hallo {name}', count: '{{count}} Tage' } as const;\nexport type MessageKey = keyof typeof de;\n",
    );
    write(
      root,
      'apps/web/src/i18n/en.ts',
      "import type { MessageKey } from './de';\nexport const en: Record<MessageKey, string> = { homeTitle: 'Home', hello: 'Hello {name}', count: '{{count}} days' };\n",
    );
    write(root, 'locales/de.json', JSON.stringify({ nav: { home: 'Start', more: { a: 'A' } } }));
    write(root, 'locales/en.json', JSON.stringify({ nav: { home: 'Home' } }));
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        requests.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: body ? JSON.parse(body) : null });
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(status === 200 ? JSON.stringify({ keys: 3, added: 3, changed: 0, removed: 0, queued: 18 }) : JSON.stringify({ error: 'unauthorized' }));
      });
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${server.address().port}/api/v1/service/i18n`;
  });

  after(() => {
    server.close();
    rmSync(root, { recursive: true, force: true });
  });

  it('ohne Schlüssel: Hinweis und Exitcode 0, keine Anfrage', async () => {
    const result = await run(root, ['--app', 'demo'], { VEIT_I18N_URL: url });
    assert.equal(result.code, 0);
    assert.match(result.stdout, /VEIT_I18N_SYNC_KEY fehlt/);
    assert.equal(requests.length, 0);
  });

  it('meldet TS-Kataloge flach mit Bearer-Schlüssel und Stand', async () => {
    const result = await run(root, ['--app', 'demo'], { VEIT_I18N_URL: `${url}/`, VEIT_I18N_SYNC_KEY: 'geheim', GITHUB_SHA: 'abc123' });
    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stdout, /demo: 3 Schlüssel, 3 neu, 0 geändert, 0 entfernt, 18 zur Übersetzung/);
    const request = requests.at(-1);
    assert.equal(request.method, 'POST');
    assert.equal(request.url, '/api/v1/service/i18n/demo/sync');
    assert.equal(request.auth, 'Bearer geheim');
    assert.deepEqual(request.body, {
      source: {
        de: { homeTitle: 'Start', hello: 'Hallo {name}', count: '{{count}} Tage' },
        en: { homeTitle: 'Home', hello: 'Hello {name}', count: '{{count}} days' },
      },
      release: 'abc123',
    });
  });

  it('JSON-Kataloge werden flach gemacht', async () => {
    const result = await run(root, ['--app', 'plenivo', '--de', 'locales/de.json', '--en', 'locales/en.json', '--release', 'r1'], {
      VEIT_I18N_URL: url,
      VEIT_I18N_SYNC_KEY: 'geheim',
    });
    assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(requests.at(-1).body, { source: { de: { 'nav.home': 'Start', 'nav.more.a': 'A' }, en: { 'nav.home': 'Home' } }, release: 'r1' });
    assert.match(result.stdout, /1 ohne en/);
  });

  it('HTTP-Fehler: Exitcode 1 mit Status und Hinweis', async () => {
    status = 401;
    const result = await run(root, ['--app', 'demo'], { VEIT_I18N_URL: url, VEIT_I18N_SYNC_KEY: 'falsch' });
    status = 200;
    assert.equal(result.code, 1);
    assert.match(result.stderr, /antwortet 401 \(Schlüssel VEIT_I18N_SYNC_KEY falsch/);
  });

  it('ohne Verbindung: Exitcode 1', async () => {
    const result = await run(root, ['--app', 'demo'], { VEIT_I18N_URL: 'http://127.0.0.1:9/x', VEIT_I18N_SYNC_KEY: 'k' });
    assert.equal(result.code, 1);
    assert.match(result.stderr, /nicht erreichbar/);
  });

  it('kaputte Angaben: Exitcode 1', async () => {
    const noApp = await run(root, [], { VEIT_I18N_SYNC_KEY: 'k' });
    assert.equal(noApp.code, 1);
    assert.match(noApp.stderr, /--app/);
    const missing = await run(root, ['--app', 'demo', '--de', 'fehlt.ts'], { VEIT_I18N_URL: url, VEIT_I18N_SYNC_KEY: 'k' });
    assert.equal(missing.code, 1);
    assert.match(missing.stderr, /fehlt\.ts fehlt/);
  });

  it('--dry-run lädt und zählt ohne Schlüssel', async () => {
    const before = requests.length;
    const result = await run(root, ['--app', 'demo', '--dry-run']);
    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stdout, /3 Schlüssel \(de\), 3 \(en\)/);
    assert.equal(requests.length, before);
  });

  it('flattenCatalog wie flattenVeitCatalog', () => {
    assert.deepEqual(flattenCatalog({ a: { b: 'x', c: [1, 'y'] }, d: null, e: true }), { 'a.b': 'x', 'a.c.0': '1', 'a.c.1': 'y', e: 'true' });
  });
});
