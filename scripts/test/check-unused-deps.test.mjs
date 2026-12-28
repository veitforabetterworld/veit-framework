import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { check, importedPackages, overrideTarget, packageOf, workspaceGlobs } from '../check-unused-deps.mjs';

const SCRIPT = fileURLToPath(new URL('../check-unused-deps.mjs', import.meta.url));

/** Projekt auf Zeit: `files` als Pfad → Text oder JSON. */
function withProject(files, run, installed = true) {
  const root = mkdtempSync(path.join(tmpdir(), 'unused-deps-'));
  try {
    for (const [name, content] of Object.entries({ 'package.json': {}, 'pnpm-workspace.yaml': "packages:\n  - 'apps/*'\n", ...files })) {
      mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      writeFileSync(path.join(root, name), typeof content === 'string' ? content : JSON.stringify(content));
    }
    if (files['apps/app/package.json'] && installed) mkdirSync(path.join(root, 'apps/app/node_modules'), { recursive: true });
    return run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const errorsOf = (files) => withProject(files, (root) => check(root).errors);
const web = (deps, more = {}) => ({ 'apps/app/package.json': { name: 'web', dependencies: Object.fromEntries(deps.map((d) => [d, '1'])), ...more } });

describe('check-unused-deps', () => {
  it('Paketnamen', () => {
    assert.equal(packageOf('@a/b/c.css'), '@a/b');
    assert.equal(packageOf('x/y'), 'x');
    for (const spec of ['./x', '../x', '@/x', 'node:fs']) assert.equal(packageOf(spec), null);
    assert.equal(overrideTarget('a>@s/b@<1.0'), '@s/b');
    assert.equal(overrideTarget('minimatch@>=7 <11.0.8'), 'minimatch');
    assert.deepEqual(workspaceGlobs('packages:\n  - "apps/*" # App\n  # - weg/*\n  - \'!apps/alt\'\nfoo:\n  - bar\n'), ['apps/*', '!apps/alt']);
  });

  it('Importe aller Arten, Kommentare zählen nicht', () => {
    const text = `import a from 'a';\nimport 'b/x.css';\nexport * from "@s/c/d";\nconst e = await import('e');\nrequire('f');\n@import "g";\n// import h from 'h';\n/* import i from 'i'; */\n`;
    assert.deepEqual([...importedPackages(text)].sort(), ['@s/c', 'a', 'b', 'e', 'f', 'g']);
  });

  it('meldet unbenutzte Pakete, auch wenn nur ein Kommentar oder Text sie nennt', () => {
    const errors = errorsOf({ ...web(['used', 'left', 'word']), 'apps/app/src/a.ts': "import 'used';\n// import 'left'\nconst x = 'word';\n" });
    assert.equal(errors.length, 2);
    assert.match(errors[0], /apps\/app\/package\.json: left wird nicht benutzt/);
    assert.match(errors[1], /word wird nicht benutzt/);
  });

  it('Befehl, Konfiguration, Peer, Typen und globaler Name gelten als benutzt', () => {
    assert.deepEqual(
      errorsOf({
        ...web(['tool-pkg', 'plug', 'main', 'peer', '@types/main', '@types/geo', '@types/node', 'ci-tool'], { scripts: { build: 'tool --fast' } }),
        'apps/app/src/a.ts': "import 'main';\nlet g: GeoJSON.Feature;\n",
        'apps/app/vite.config.ts': "export default { plugins: ['plug'] };\n",
        '.github/workflows/ci.yml': 'run: pnpm exec ci-tool\n',
        'apps/app/node_modules/tool-pkg/package.json': { bin: { tool: 'x.js' } },
        'apps/app/node_modules/main/package.json': { peerDependencies: { peer: '*' } },
        'apps/app/node_modules/@types/geo/package.json': {},
        'apps/app/node_modules/@types/geo/index.d.ts': 'export as namespace GeoJSON;\n',
      }),
      [],
    );
  });

  it('Typen neben eigenen Typen', () => {
    const errors = errorsOf({ ...web(['main', '@types/main']), 'apps/app/src/a.ts': "import 'main';", 'apps/app/node_modules/main/package.json': { types: 'index.d.ts' } });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /@types\/main ist überflüssig/);
  });

  it('Ausnahme mit Grund; überholte Ausnahme fällt auf', () => {
    const veit = { unusedDepsAllow: { left: 'lädt der Host' } };
    assert.deepEqual(errorsOf(web(['left'], { veit })), []);
    assert.match(errorsOf({ ...web(['left'], { veit }), 'apps/app/a.ts': "import 'left';" })[0], /nicht mehr nötig/);
  });

  it('Overrides und Build-Freigaben ohne Paket', () => {
    const errors = errorsOf({
      'package.json': { pnpm: { overrides: { 'here@<2': '2', 'a>gone@1': '1' }, onlyBuiltDependencies: ['@s/here', 'away'] } },
      'pnpm-lock.yaml': "overrides:\n  a>gone@1: 1\n\npackages:\n\n  here@2.0.0:\n    x: 1\n\n  '@s/here@1.0.0':\n    x: 1\n",
    });
    assert.equal(errors.length, 2);
    assert.match(errors[0], /overrides „a>gone@1“/);
    assert.match(errors[1], /onlyBuiltDependencies „away“/);
  });

  it('Framework-Pakete im Workspace: unmittelbar, mittelbar und über den Pfad genutzt', () => {
    const errors = errorsOf({
      'pnpm-workspace.yaml': 'packages:\n  - apps/*\n  - veit-framework/packages/*\n',
      ...web(['@veit/a']),
      'apps/app/src/a.ts': "import '@veit/a';",
      'apps/app/tsconfig.json': '{ "paths": { "x": ["../../veit-framework/packages/c/src"] } }',
      ...Object.fromEntries(['a', 'b', 'c', 'd'].map((n) => [`veit-framework/packages/${n}/package.json`, { name: `@veit/${n}`, dependencies: n === 'a' ? { '@veit/b': '1' } : {} }])),
    });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /ungenutzte Framework-Pakete ein: veit-framework\/packages\/d\n/);
  });

  it('nicht installiert: Ordner überspringen, ohne jede Installation Fehler', () => {
    const files = web(['left']);
    withProject(files, (root) => {
      assert.match(check(root).errors[0], /erst pnpm install/);
      mkdirSync(path.join(root, 'node_modules'));
      assert.deepEqual(check(root).errors, []);
      assert.deepEqual(check(root).skipped, [path.join('apps/app/package.json')]);
    }, false);
  });

  it('Exitcodes', () => {
    withProject(web(['left']), (root) => {
      const bad = spawnSync(process.execPath, [SCRIPT], { cwd: path.join(root, 'apps/app'), encoding: 'utf8' });
      assert.equal(bad.status, 1);
      assert.match(bad.stderr, /1 Funde/);
      writeFileSync(path.join(root, 'apps/app/a.js'), "require('left');");
      assert.equal(spawnSync(process.execPath, [SCRIPT, '--root', root]).status, 0);
    });
  });
});
