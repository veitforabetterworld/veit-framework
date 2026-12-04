import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { findThemeLogic } from '../check-theme-logic.mjs';

function write(root, file, content) {
  const full = path.join(root, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

describe('findThemeLogic', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'veit-theme-logic-'));
  after(() => rmSync(root, { recursive: true, force: true }));

  it('meldet eigene Theme-Logik und lässt erlaubte Stellen aus', () => {
    write(root, 'theme.ts', "const q = matchMedia('(prefers-color-scheme: light)');\ndocument.documentElement.setAttribute('data-theme', 'light');\n");
    write(root, 'Header.tsx', "document.documentElement.classList.toggle('dark', on);\n");
    write(root, 'brand.css', '[data-theme="light"] { --primary: #000; }\n@media (prefers-color-scheme: dark) { :root { --x: 1; } }\n');
    write(root, 'map.ts', "const dark = matchMedia('(prefers-color-scheme: dark)'); // theme-logic-ignore\n");
    write(root, 'ok.tsx', "const { resolved } = useVeitTheme();\n");
    write(root, 'legacy.ts', "document.documentElement.style.colorScheme = 'dark';\n");
    write(root, 'node_modules/x/index.js', "matchMedia('(prefers-color-scheme: dark)')\n");
    const findings = findThemeLogic(root, new Set(['legacy.ts']));
    assert.deepEqual(findings.sort(), [
      'Header.tsx:1: Klasse light/dark selbst setzen',
      'brand.css:2: prefers-color-scheme abfragen',
      'theme.ts:1: prefers-color-scheme abfragen',
      'theme.ts:2: data-theme selbst setzen',
    ]);
  });
});
