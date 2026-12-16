import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkI18nCentralText, findI18nCentral } from '../check-i18n-central.mjs';

const SCRIPT = fileURLToPath(new URL('../check-i18n-central.mjs', import.meta.url));
const FIXTURES = fileURLToPath(new URL('./fixtures/i18n-central/', import.meta.url));
const FRAMEWORK = fileURLToPath(new URL('../../', import.meta.url));
const HOOK = fileURLToPath(new URL('../git-hooks/pre-commit', import.meta.url));

describe('check-i18n-central', () => {
  it('lässt den Weg über @veit/react-i18n durch', () => {
    assert.deepEqual(findI18nCentral(path.join(FIXTURES, 'good')), []);
  });

  it('meldet eigene Sprachlogik, Katalog-Importe, fehlendes app und Schlüssel als Text', () => {
    const findings = findI18nCentral(path.join(FIXTURES, 'bad')).map((line) => line.replace(/ \(.*\)$/, '')).sort();
    assert.deepEqual(findings, [
      'i18n/index.ts:5: createVeitI18n ohne app',
      'lib/t.ts:1: Katalog ../i18n/de außerhalb von src/i18n importieren',
      'lib/t.ts:11: Katalog ../i18n/en außerhalb von src/i18n laden',
      'lib/t.ts:12: alte Übersetzungspipeline',
      'lib/t.ts:5: Schlüssel als Text',
      'lib/t.ts:8: Schlüssel als Text',
      'lib/t.ts:9: Schlüssel als Text',
      'lib/t.ts:10: Schlüssel als Text',
      'store/LocaleContext.tsx:2: Katalog ../../locales/de.json außerhalb von src/i18n importieren',
      'store/LocaleContext.tsx:5: eigener Context für die Sprache',
      'store/LocaleContext.tsx:7: eigener Provider für die Sprache',
      'store/LocaleContext.tsx:8: Texte per /locales abrufen',
    ].sort());
  });

  it('einzelne Regeln', () => {
    const check = (content, inI18n = false) => checkI18nCentralText('x.ts', content, inI18n);
    assert.equal(check("fetch('/api/locales/de')").length, 1);
    assert.equal(check("const r = await fetch('/api/items')").length, 0);
    assert.equal(check('export const LanguageContext = React.createContext(null);').length, 1);
    assert.equal(check('const ThemeContext = createContext(null);').length, 0);
    assert.equal(check('export const { I18nProvider, useI18n } = createVeitI18n({ app, catalogs });').length, 0);
    assert.equal(check("createVeitI18n({ catalogs: { de, en }, legacyStorageKeys: ['x'] })").length, 1);
    assert.equal(check("createVeitI18n({\n  app: 'x',\n  catalogs: { de, en },\n})").length, 0);
    assert.equal(check('createVeitI18n(options)').length, 0);
    assert.equal(check("i18next.t('a', { defaultValue: key })").length, 1);
    assert.equal(check("import { de } from './de';", true).length, 0);
    assert.equal(check("import { de } from '../i18n/de';").length, 1);
    assert.equal(check("import { type MessageKey } from '../i18n/de';").length, 0);
    assert.equal(check("import { createVeitI18n } from '@veit/react-i18n';").length, 0);
    assert.equal(check("const g = import('@vitalets/google-translate-api');").length, 1);
  });

  it('CLI: Exitcode, --files nur für geänderte Dateien', () => {
    const good = spawnSync(process.execPath, [SCRIPT, '--src', 'good'], { cwd: FIXTURES, encoding: 'utf8' });
    assert.equal(good.status, 0, good.stderr);
    const bad = spawnSync(process.execPath, [SCRIPT, '--src', 'bad'], { cwd: FIXTURES, encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /bad\/store\/LocaleContext\.tsx:5: eigener Context/);
    const one = spawnSync(process.execPath, [SCRIPT, '--src', 'bad', '--files', 'bad/i18n/index.ts,good/pages/Home.tsx'], { cwd: FIXTURES, encoding: 'utf8' });
    assert.equal(one.status, 1);
    assert.deepEqual(one.stderr.split('\n').filter((line) => line.startsWith('  ')), ['  bad/i18n/index.ts:5: createVeitI18n ohne app (Kennung beim Textdienst)']);
    const none = spawnSync(process.execPath, [SCRIPT, '--src', 'bad', '--files', 'good/pages/Home.tsx'], { cwd: FIXTURES, encoding: 'utf8' });
    assert.equal(none.status, 0, none.stderr);
  });

  it('pre-commit-Vorlage prüft nur vorgemerkte Dateien (Framework als Symlink)', () => {
    const repo = mkdtempSync(path.join(tmpdir(), 'veit-i18n-hook-'));
    try {
      const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
      git('init', '-q');
      symlinkSync(FRAMEWORK, path.join(repo, 'veit-framework'));
      mkdirSync(path.join(repo, 'apps/web/src'), { recursive: true });
      writeFileSync(path.join(repo, 'apps/web/src/t.ts'), 'export const t = (messages: Record<string, string>, key: string) => messages[key] ?? key;\n');
      writeFileSync(path.join(repo, 'apps/web/src/ok.ts'), 'export const ok = 1;\n');
      const hook = () => spawnSync('sh', [HOOK], { cwd: repo, encoding: 'utf8' });
      git('add', 'apps/web/src/ok.ts');
      assert.equal(hook().status, 0);
      git('add', 'apps/web/src/t.ts');
      const result = hook();
      assert.equal(result.status, 1);
      assert.match(result.stderr, /apps\/web\/src\/t\.ts:1: Schlüssel als Text/);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
