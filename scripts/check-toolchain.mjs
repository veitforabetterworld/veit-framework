#!/usr/bin/env node
/**
 * Prüft, ob ein Host-Projekt die gemeinsame Toolchain nutzt: pnpm 10, Node 22, Vite 8, TypeScript 5.9.
 *
 *   node veit-framework/scripts/check-toolchain.mjs [--root .] [--warn-only] [--runtime]
 *
 * Geprüft werden
 *   - `packageManager` der Root-package.json (pnpm@10.x)
 *   - `engines.node`, `.nvmrc`, `.node-version` (falls vorhanden: 22)
 *   - `node-version:` in `.github/workflows/*.yml` (22)
 *   - vite und typescript in allen package.json des Workspaces (Root, apps/*, packages/* laut pnpm-workspace.yaml;
 *     ohne das eingebundene veit-framework): angegebene Version und, falls installiert, die tatsächliche Version.
 *     `pnpm.overrides` der Root-package.json zählt für alle.
 *   - mit --runtime zusätzlich die laufende Node- und pnpm-Version
 * Abweichungen werden gemeldet; Exit 1, außer mit --warn-only.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXPECTED = { pnpm: '10', node: '22', vite: '8', typescript: '5.9' };

/** Major bzw. Major.Minor der niedrigsten Version, die eine Angabe wie `^5.9.3`, `~8.0.0`, `>=22`, `22.x` erlaubt. */
export function baseVersion(spec) {
  const m = /(\d+)(?:\.(\d+|x|\*))?/.exec(String(spec).replace(/^npm:[^@]+@/, ''));
  if (!m) return null;
  return { major: m[1], minor: m[2] && /^\d+$/.test(m[2]) ? m[2] : null };
}

/** Ob eine Angabe zur erwarteten Version passt (`8` = Major, `5.9` = Major.Minor). */
export function matches(spec, expected) {
  if (spec === undefined || spec === null) return true;
  if (/^(workspace:|link:|file:|catalog:)/.test(spec)) return true;
  const v = baseVersion(spec);
  if (!v) return false;
  const [major, minor] = expected.split('.');
  if (v.major !== major) return false;
  if (minor === undefined) return true;
  if (v.minor === null) return false;
  // `^5.7.2` erlaubt zwar 5.9, legt es aber nicht fest; verlangt ist 5.9 als Basis.
  return v.minor === minor;
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** Workspace-Ordner aus pnpm-workspace.yaml (einfache Globs `dir/*` und feste Pfade). */
export function workspaceDirs(root) {
  const dirs = [root];
  const file = path.join(root, 'pnpm-workspace.yaml');
  if (!existsSync(file)) return dirs;
  const globs = [];
  let inPackages = false;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (/^packages:\s*$/.test(line)) { inPackages = true; continue; }
    if (inPackages && /^\S/.test(line)) inPackages = false;
    const m = inPackages && /^\s*-\s*['"]?([^'"#]+?)['"]?\s*(#.*)?$/.exec(line);
    if (m) globs.push(m[1].trim());
  }
  for (const glob of globs) {
    if (glob.startsWith('!')) continue;
    if (glob.endsWith('/*')) {
      const base = path.join(root, glob.slice(0, -2));
      if (!existsSync(base)) continue;
      for (const name of readdirSync(base)) {
        const dir = path.join(base, name);
        if (statSync(dir).isDirectory() && existsSync(path.join(dir, 'package.json'))) dirs.push(dir);
      }
    } else if (existsSync(path.join(root, glob, 'package.json'))) {
      dirs.push(path.join(root, glob));
    }
  }
  return dirs;
}

function installedVersion(dir, name) {
  const file = path.join(dir, 'node_modules', name, 'package.json');
  try {
    return readJson(file).version;
  } catch {
    return undefined;
  }
}

/** Liefert die Abweichungen als Liste lesbarer Zeilen. */
export function checkToolchain(root, options = {}) {
  const problems = [];
  const rel = (f) => path.relative(root, f).replace(/\\/g, '/') || '.';
  const rootPkgFile = path.join(root, 'package.json');
  if (!existsSync(rootPkgFile)) return [`${rel(rootPkgFile)} fehlt`];
  const rootPkg = readJson(rootPkgFile);

  const pm = /^pnpm@(\S+)/.exec(rootPkg.packageManager ?? '');
  if (!pm) problems.push(`package.json: packageManager fehlt oder ist nicht pnpm (soll pnpm@${EXPECTED.pnpm}.x)`);
  else if (!matches(pm[1], EXPECTED.pnpm)) problems.push(`package.json: packageManager pnpm@${pm[1]}, soll pnpm@${EXPECTED.pnpm}.x`);

  if (rootPkg.engines?.node && !matches(rootPkg.engines.node, EXPECTED.node)) {
    problems.push(`package.json: engines.node ${rootPkg.engines.node}, soll ${EXPECTED.node}`);
  }
  for (const name of ['.nvmrc', '.node-version']) {
    const file = path.join(root, name);
    if (existsSync(file)) {
      const v = readFileSync(file, 'utf8').trim().replace(/^v/, '');
      if (!matches(v, EXPECTED.node)) problems.push(`${name}: ${v}, soll ${EXPECTED.node}`);
    }
  }

  const wfDir = path.join(root, '.github', 'workflows');
  if (existsSync(wfDir)) {
    for (const name of readdirSync(wfDir).filter((n) => /\.ya?ml$/.test(n))) {
      const lines = readFileSync(path.join(wfDir, name), 'utf8').split(/\r?\n/);
      lines.forEach((line, i) => {
        const m = /^\s*node-version:\s*['"]?([^'"\s#]+)/.exec(line);
        if (m && !m[1].startsWith('${{') && !matches(m[1], EXPECTED.node)) {
          problems.push(`.github/workflows/${name}:${i + 1}: node-version ${m[1]}, soll ${EXPECTED.node}`);
        }
      });
    }
  }

  const overrides = rootPkg.pnpm?.overrides ?? {};
  const frameworkDir = path.resolve(root, options.frameworkDir ?? 'veit-framework');
  for (const tool of ['vite', 'typescript']) {
    const expected = EXPECTED[tool];
    const override = overrides[tool];
    if (override !== undefined && !matches(override, expected)) {
      problems.push(`package.json: pnpm.overrides.${tool} ${override}, soll ${expected}`);
    }
    for (const dir of workspaceDirs(root)) {
      if (dir.startsWith(frameworkDir + path.sep)) continue;
      const file = path.join(dir, 'package.json');
      const pkg = readJson(file);
      const spec = pkg.dependencies?.[tool] ?? pkg.devDependencies?.[tool];
      if (spec !== undefined && override === undefined && !matches(spec, expected)) {
        problems.push(`${rel(file)}: ${tool} ${spec}, soll ${expected}`);
      }
      const installed = spec !== undefined ? installedVersion(dir, tool) : undefined;
      if (installed && !matches(installed, expected)) {
        problems.push(`${rel(file)}: installiert ist ${tool} ${installed}, soll ${expected}`);
      }
    }
  }

  if (options.runtime) {
    const node = process.versions.node;
    if (!matches(node, EXPECTED.node)) problems.push(`laufendes Node ${node}, soll ${EXPECTED.node}`);
    try {
      const pnpm = execFileSync('pnpm', ['--version'], { encoding: 'utf8', shell: process.platform === 'win32' }).trim();
      if (!matches(pnpm, EXPECTED.pnpm)) problems.push(`laufendes pnpm ${pnpm}, soll ${EXPECTED.pnpm}`);
    } catch {
      problems.push('pnpm nicht gefunden');
    }
  }
  return problems;
}

function main() {
  const args = process.argv.slice(2);
  const rootIndex = args.indexOf('--root');
  const root = path.resolve(rootIndex >= 0 ? args[rootIndex + 1] : process.cwd());
  const problems = checkToolchain(root, { runtime: args.includes('--runtime') });
  const want = `pnpm ${EXPECTED.pnpm}, Node ${EXPECTED.node}, Vite ${EXPECTED.vite}, TypeScript ${EXPECTED.typescript}`;
  if (problems.length === 0) {
    console.log(`check-toolchain: ok (${want})`);
    return;
  }
  console.error(`check-toolchain: ${problems.length} Abweichung(en) von ${want}:`);
  for (const p of problems) console.error(`  - ${p}`);
  if (!args.includes('--warn-only')) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
