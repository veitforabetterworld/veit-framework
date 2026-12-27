import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { findTextProblems, sameText, scanSource } from '../check-i18n-texts.mjs';

const SCRIPT = fileURLToPath(new URL('../check-i18n-texts.mjs', import.meta.url));
const scan = (text, file = 'a.tsx') => scanSource([{ file, text }]);
const check = (catalog, source, more = {}) =>
  findTextProblems({ de: catalog, en: Object.fromEntries(Object.entries(catalog).map(([k, v]) => [k, `en ${v}`])), scan: scan(source), ...more });

describe('check-i18n-texts', () => {
  it('Vergleichsform: Auslassung und Punkt am Satzende zählen nicht', () => {
    assert.equal(sameText('Keine Treffer.'), sameText('Keine Treffer'));
    assert.equal(sameText('Suchen …'), sameText('Suchen'));
    assert.notEqual(sameText('Gespeichert.'), sameText('Gespeichert'));
    assert.notEqual(sameText(' m'), sameText('m'));
  });

  it('doppelt, mit Ausnahme', () => {
    const catalog = { a: 'Keine Treffer', b: 'Keine Treffer.' };
    assert.deepEqual(check(catalog, "t('a'); t('b')"), ['doppelt: a, b („Keine Treffer“)']);
    assert.deepEqual(check(catalog, "t('a'); t('b')", { allowDuplicates: ['b'] }), []);
    // Gleiches Deutsch, anderes Englisch: verschiedene Texte.
    assert.deepEqual(findTextProblems({ de: { a: 'Weiter', b: 'Weiter' }, en: { a: 'Next', b: 'Continue' }, scan: scan("t('a'); t('b')") }), []);
  });

  it('unbenutzt: wörtlich, Muster, Präfix, Helfer und ganzer Bereich gelten als benutzt', () => {
    const catalog = { 'room.kind_big': '1', 'room.title': '2', 'pdf.total': '3', 'csv.mode': '4', 'old.x': '5' };
    const source = "t(`room.kind_${kind}`); const k = 'room.title'; loadLocalePrefix(locale, 'pdf'); const pk = (k) => t(`${ns}.${k}`); pk('mode')";
    assert.deepEqual(check(catalog, source), ['unbenutzt: old.x']);
    assert.deepEqual(check({ 'a.b': 'x' }, "key.startsWith('a.')"), ['unbenutzt: a.b']);
  });

  it('fehlt: nur eine Sprache, leer, Aufruf ohne Text; eigenes t zählt nicht', () => {
    const problems = findTextProblems({ de: { a: 'A', c: '' }, en: { b: 'B', c: 'C' }, scan: scan("t('a'); t('b'); t('c'); t('d')") });
    assert.deepEqual(problems, ['fehlt in en: a', 'fehlt in de: b', 'leer in de: c', 'fehlt: b (a.tsx)', 'fehlt: d (a.tsx)']);
    assert.deepEqual(findTextProblems({ de: {}, en: {}, scan: scan("const t = veitAuthT(l); t('auth.login')") }), []);
  });

  it('Verweise', () => {
    assert.deepEqual(check({ gone: 'Weg' }, "fail('lamp.gone')", { aliases: { 'lamp.gone': 'gone' } }), []);
    assert.deepEqual(check({ gone: 'Weg' }, "t('gone')", { aliases: { x: 'nope', y: 'gone' } }), [
      'Verweis x zeigt auf unbekannten Schlüssel nope',
      'Verweis unbenutzt: x',
      'Verweis unbenutzt: y',
    ]);
  });

  it('findet die Kataloge selbst, Exitcode 1 bei Funden', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'i18n-texts-'));
    try {
      mkdirSync(path.join(root, 'locales'));
      mkdirSync(path.join(root, 'apps/web/src'), { recursive: true });
      const write = (de) => {
        writeFileSync(path.join(root, 'locales/de.json'), JSON.stringify(de));
        writeFileSync(path.join(root, 'locales/en.json'), JSON.stringify(de));
      };
      writeFileSync(path.join(root, 'apps/web/src/a.tsx'), "t('nav.home')");
      const run = () => spawnSync(process.execPath, [SCRIPT, '--root', root], { encoding: 'utf8' });
      write({ nav: { home: 'Start' } });
      assert.equal(run().status, 0, run().stderr);
      write({ nav: { home: 'Start', zzz_alt: 'Alt' } });
      const bad = run();
      assert.equal(bad.status, 1);
      assert.match(bad.stderr, /unbenutzt: nav\.zzz_alt/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
