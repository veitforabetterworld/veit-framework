import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, it } from 'node:test';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'sync-twa-theme.mjs');
const META = '<meta name="theme-color" content="#DAA520" />';

function write(root, file, content) {
  const full = path.join(root, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function run(root, check) {
  return spawnSync(process.execPath, [SCRIPT], {
    encoding: 'utf8',
    env: {
      ...process.env,
      TWA_ROOT: root,
      TWA_HOST: 'app.example.org',
      TWA_THEME: '#DAA520',
      TWA_BACKGROUND: '#DAA520',
      TWA_NAV: '#A97400',
      TWA_CHECK: check ? '1' : '',
    },
  });
}

function setup(root, { vite, html }) {
  write(root, 'apps/web/vite.config.ts', vite);
  write(root, 'apps/web/index.html', `<!doctype html>\n<html><head>${html}<title>x</title></head></html>\n`);
  write(root, 'android-twa/twa-manifest.json', '{"appVersionName":"1.0.0","appVersionCode":1}\n');
  // Erster Lauf ohne Prüfung bringt das TWA-Manifest auf Stand; danach zählt nur index.html.
  assert.equal(run(root, false).status, 0);
}

describe('sync-twa-theme: index.html', () => {
  let root;
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'veit-twa-sync-'));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('verlangt ohne veitThemeBoot die Markenfarbe als theme-color', () => {
    setup(root, { vite: 'export default {};\n', html: META });
    assert.equal(run(root, true).status, 0);
    write(root, 'apps/web/index.html', '<html><head></head></html>\n');
    const res = run(root, true);
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /theme-color meta nicht gefunden/);
  });

  it('akzeptiert index.html ohne theme-color, wenn veitThemeBoot sie setzt', () => {
    setup(root, {
      vite: "plugins: [veitThemeBoot({ themeColors: { light: '#fff', dark: '#000' } })]\n",
      html: '',
    });
    const res = run(root, true);
    assert.equal(res.status, 0, res.stderr);
    assert.doesNotMatch(readFileSync(path.join(root, 'apps/web/index.html'), 'utf8'), /theme-color/);
  });

  it('gleicht eine noch vorhandene theme-color auch mit veitThemeBoot an', () => {
    setup(root, {
      vite: "plugins: [veitThemeBoot({ themeColors: { light: '#fff', dark: '#000' } })]\n",
      html: '<meta name="theme-color" content="#123456" />',
    });
    assert.match(readFileSync(path.join(root, 'apps/web/index.html'), 'utf8'), /content="#DAA520"/);
  });
});
