import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { checkToolchain, matches, workspaceDirs } from '../check-toolchain.mjs';

function write(root, file, content) {
  const full = path.join(root, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
}

describe('matches', () => {
  it('vergleicht Major bzw. Major.Minor der Basis-Version', () => {
    assert.equal(matches('10.33.2', '10'), true);
    assert.equal(matches('9.15.0', '10'), false);
    assert.equal(matches('^8.0.3', '8'), true);
    assert.equal(matches('^6.3.5', '8'), false);
    assert.equal(matches('~5.9.3', '5.9'), true);
    assert.equal(matches('^5.7.2', '5.9'), false);
    assert.equal(matches('5.9.3', '5.9'), true);
    assert.equal(matches('>=22', '22'), true);
    assert.equal(matches('22.x', '22'), true);
    assert.equal(matches('workspace:*', '8'), true);
  });
});

describe('checkToolchain', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'veit-toolchain-'));
  after(() => rmSync(root, { recursive: true, force: true }));

  it('ist zufrieden mit einem passenden Projekt', () => {
    write(root, 'package.json', { packageManager: 'pnpm@10.33.2', pnpm: { overrides: { typescript: '~5.9.3' } } });
    write(root, 'pnpm-workspace.yaml', "packages:\n  - 'apps/*'\n  - 'veit-framework/packages/*'\n");
    write(root, 'apps/web/package.json', { devDependencies: { vite: '^8.0.3', typescript: '^5.7.2' } });
    write(root, 'apps/web/node_modules/vite/package.json', { version: '8.0.5' });
    // Framework-Pakete zählen nicht.
    write(root, 'veit-framework/packages/x/package.json', { devDependencies: { vite: '^6.0.0' } });
    write(root, '.nvmrc', 'v22.11.0\n');
    write(root, '.github/workflows/ci.yml', 'jobs:\n  a:\n    steps:\n      - uses: actions/setup-node@v5\n        with:\n          node-version: 22\n');
    assert.deepEqual(checkToolchain(root), []);
    assert.equal(workspaceDirs(root).length, 3);
  });

  it('meldet jede Abweichung mit Datei', () => {
    write(root, 'package.json', { packageManager: 'pnpm@9.15.0' });
    write(root, 'apps/web/package.json', { devDependencies: { vite: '^6.3.5', typescript: '^5.7.2' } });
    write(root, 'apps/web/node_modules/vite/package.json', { version: '6.3.5' });
    write(root, '.github/workflows/ci.yml', '      - uses: actions/setup-node@v5\n        with:\n          node-version: 20\n');
    const problems = checkToolchain(root);
    assert.ok(problems.some((p) => p.includes('pnpm@9.15.0')));
    assert.ok(problems.some((p) => p.startsWith('apps/web/package.json: vite ^6.3.5')));
    assert.ok(problems.some((p) => p.includes('installiert ist vite 6.3.5')));
    assert.ok(problems.some((p) => p.startsWith('apps/web/package.json: typescript ^5.7.2')));
    assert.ok(problems.some((p) => p.includes('ci.yml:3: node-version 20')));
  });
});
