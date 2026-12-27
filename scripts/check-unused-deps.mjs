#!/usr/bin/env node
/**
 * Prüft, ob Pakete übrig geblieben sind, die niemand mehr braucht. Sie kosten Installationszeit und Platz und melden
 * Sicherheitslücken in Code, den die App gar nicht nutzt.
 *   unbenutzt   Paket in einer package.json, das im Code, in Konfigurationen und in Skripten nicht vorkommt
 *   Typen       `@types/x`, obwohl x seine Typen selbst mitbringt
 *   Override    Eintrag in `pnpm.overrides`, `patchedDependencies` oder `onlyBuiltDependencies`, dessen Paket nicht mehr in
 *               pnpm-lock.yaml steht
 *   Workspace   Framework-Paket, das pnpm-workspace.yaml einbindet, aber kein Paket des Projekts (auch mittelbar) nutzt
 *               und kein Pfad `veit-framework/packages/x` nennt; seine Abhängigkeiten werden sonst mitinstalliert
 *
 *   --root <ordner>   Default: nächster Ordner nach oben mit pnpm-workspace.yaml, sonst der aktuelle
 *
 * Als benutzt gilt ein Paket, wenn es importiert wird (auch `require`, `import()`, `@import`, tsconfig `types`), in einer
 * Konfigurationsdatei steht, sein Befehl in einem Skript oder Workflow vorkommt, ein benutztes Paket es als
 * Peer-Abhängigkeit verlangt oder es die Typen (`@types/x`) zu einem vorhandenen Paket liefert. Kommentare zählen nicht.
 * Befehle, Peers und Typen liest die Prüfung aus node_modules. Ordner, die nicht installiert sind (`pnpm install --filter`),
 * überspringt sie mit einem Hinweis; ist gar nichts installiert, endet sie mit Fehler.
 *
 * Bewusste Ausnahmen mit Grund in der package.json, in der das Paket steht:
 *   "veit": { "unusedDepsAllow": { "paket": "Grund" } }
 * Exitcode 1 bei Funden, auch bei Ausnahmen, die nicht mehr nötig sind.
 */
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const FRAMEWORK = 'veit-framework';
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.turbo', 'test-results', 'playwright-report']);
const CODE = /\.(?:[cm]?[jt]sx?|css|scss|html|vue|svelte|mdx)$/;
const CONFIG = /(?:^|[./-])(?:config|rc|setup)\.(?:[cm]?[jt]s|json|ya?ml)$|^\.[\w-]+rc(?:\.\w+)?$|^tsconfig.*\.json$|^(?:app|babel|metro|capacitor|components|nest-cli)\.(?:config\.)?(?:json|js|cjs)$/;
const SHELL = /\.(?:sh|bash|ya?ml|conf|service)$|^Dockerfile|^(?:pre-commit|pre-push|commit-msg)$/;
const SECTIONS = ['dependencies', 'devDependencies', 'optionalDependencies'];
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));

/** Ganze Kommentarzeilen und Blockkommentare entfernen (Zeichenketten mit `//` darin bleiben). */
export function stripComments(text) {
  return text.replace(/^\s*\/\*[\s\S]*?\*\//gm, '').replace(/^\s*(?:\/\/|\*).*$/gm, '');
}

/** Paketname einer Importangabe: `@a/b/c` → `@a/b`, `x/y` → `x`; null bei Pfaden, `node:` und Aliasen wie `@/x`. */
export function packageOf(spec) {
  const m = /^(@[a-z0-9~][\w.~-]*\/[\w.~-]+|[a-z0-9~][\w.~-]*)(?:\/|$)/i.exec(spec.replace(/^~/, ''));
  return m && !spec.startsWith('node:') ? m[1] : null;
}

/** Alle importierten Pakete eines Quelltexts. */
export function importedPackages(text) {
  const found = new Set();
  const clean = stripComments(text);
  const patterns = [
    /\bfrom\s*['"]([^'"\n]+)['"]/g,
    /\bimport\s*['"]([^'"\n]+)['"]/g,
    /\b(?:import|require|require\.resolve|import\.meta\.resolve|resolve)\s*\(\s*(?:\/\*[\s\S]*?\*\/\s*)?['"`]([^'"`\n]+)['"`]/g,
    /@(?:import|plugin|source|reference|config|use)\s+(?:url\()?['"]([^'"\n]+)['"]/g,
  ];
  for (const re of patterns) for (const m of clean.matchAll(re)) { const name = packageOf(m[1]); if (name) found.add(name); }
  for (const m of text.matchAll(/\/\/\/\s*<reference\s+types=["']([^"']+)["']/g)) found.add(packageOf(m[1]));
  return found;
}

/** Zeichenketten einer Konfiguration, die ein Paket nennen können (`plugins: ['x']`, `"types": ["vite/client"]`). */
function quotedPackages(text) {
  return new Set([...stripComments(text).matchAll(/['"]([@a-z][^'"\s]*)['"]/gi)].map((m) => packageOf(m[1])).filter(Boolean));
}

function walk(dir, skip, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name) && !skip.has(path)) walk(path, skip, out);
    } else if (entry.isFile() && statSync(path).size < 3_000_000) out.push(path);
  }
  return out;
}

/** `packages:` aus pnpm-workspace.yaml: Globs `dir/*`, feste Pfade und Ausschlüsse mit `!`. */
export function workspaceGlobs(text) {
  const globs = [];
  let inside = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^packages:\s*(#.*)?$/.test(line)) { inside = true; continue; }
    if (inside && /^[^\s#-]/.test(line)) inside = false;
    const m = inside && /^\s*-\s*(?:'([^']+)'|"([^"]+)"|([^'"#\s]+))/.exec(line);
    if (m) globs.push(m[1] ?? m[2] ?? m[3]);
  }
  return globs;
}

function packageDirs(root) {
  const file = join(root, 'pnpm-workspace.yaml');
  const dirs = new Set();
  // Das Framework selbst hat keine pnpm-workspace.yaml.
  for (const glob of existsSync(file) ? workspaceGlobs(readFileSync(file, 'utf8')) : ['packages/*']) {
    const drop = glob.startsWith('!');
    const path = join(root, glob.replace(/^!/, '').replace(/\/$/, ''));
    const list = /\/\*{1,2}$/.test(path)
      ? (existsSync(dirname(path)) ? readdirSync(dirname(path)).map((name) => join(dirname(path), name)) : [])
      : [path];
    for (const dir of list) if (drop) dirs.delete(dir); else if (existsSync(join(dir, 'package.json'))) dirs.add(dir);
  }
  return [...dirs];
}

/** Ordner eines installierten Pakets, gesucht wie Node es tut (Ordner aufwärts bis zur Wurzel). */
function installedDir(dir, name, root) {
  for (let d = dir; ; d = dirname(d)) {
    const found = join(d, 'node_modules', name);
    if (existsSync(join(found, 'package.json'))) return found;
    if (d === root || d === dirname(d)) return null;
  }
}

/** package.json eines installierten Pakets. */
function installed(dir, name, root) {
  const found = installedDir(dir, name, root);
  return found && readJson(join(found, 'package.json'));
}

function binsOf(name, pkg) {
  const own = name.split('/').pop();
  if (!pkg) return [own];
  if (typeof pkg.bin === 'string') return [own];
  return Object.keys(pkg.bin ?? {});
}

/** Name am Anfang eines Override-Schlüssels: `a>b@<1` → `b`, `@s/p@7` → `@s/p`. */
export function overrideTarget(key) {
  // Nur ein `>` zwischen zwei Paketen trennt; `glob@>=9 <14` enthält Vergleichszeichen.
  const last = key.split(/>(?=@?[a-z])/i).pop();
  return /^(@[^/]+\/[^@]+|[^@]+)/.exec(last)[1];
}

/** Ob ein installiertes Paket eigene Typen mitbringt. */
const hasTypes = (pkg) => Boolean(pkg && (pkg.types || pkg.typings || /"types":/.test(JSON.stringify(pkg.exports ?? {}))));
/** `@types/a__b` → `@a/b`, `@types/x` → `x`. */
const typedPackage = (name) => { const base = name.slice('@types/'.length); return base.includes('__') ? `@${base.replace('__', '/')}` : base; };

export function check(root) {
  const errors = [];
  const skipped = [];
  const rootPkg = existsSync(join(root, 'package.json')) ? readJson(join(root, 'package.json')) : {};
  const all = packageDirs(root);
  const frameworkRoot = join(root, FRAMEWORK) + sep;
  const own = all.filter((dir) => !dir.startsWith(frameworkRoot));
  const framework = all.filter((dir) => dir.startsWith(frameworkRoot));

  const ownSet = new Set([root, ...own]);
  const files = new Map([...ownSet].map((dir) => [dir, walk(dir, new Set([...ownSet, join(root, FRAMEWORK)].filter((d) => d !== dir)))]));
  const pkgs = new Map([...ownSet].map((dir) => [dir, dir === root ? rootPkg : readJson(join(dir, 'package.json'))]));

  // Befehle stehen in Skripten der package.json, in Shell-Skripten und Workflows, auch für Pakete anderer Ordner.
  const commands = [];
  for (const [dir, list] of files) {
    commands.push(...Object.values(pkgs.get(dir).scripts ?? {}));
    for (const file of list) if (SHELL.test(basename(file)) && basename(file) !== 'pnpm-lock.yaml') commands.push(readFileSync(file, 'utf8').replace(/^\s*#.*$/gm, ''));
    // Aufrufe aus Node-Skripten: spawn('pnpm', ['exec', 'tool'])
    for (const file of list) if (/\.(?:[cm]js|ts)$/.test(file) && /scripts?[\\/]/.test(file)) {
      const text = readFileSync(file, 'utf8');
      if (/child_process/.test(text)) commands.push(stripComments(text));
    }
  }
  const commandText = commands.join('\n');
  const calls = (bin) => new RegExp(`(?:^|[\\s'"\`/;&|(=])${escapeRe(bin)}(?:$|[\\s'"\`;&|)@])`, 'm').test(commandText);

  /** `export as namespace X` des Typpakets, und X kommt als `X.` im Code des Ordners vor. */
  const globals = (dir, name) => {
    const index = installedDir(dir, name, root);
    const file = index && join(index, 'index.d.ts');
    const space = file && existsSync(file) && /^(?:export as namespace|declare namespace) (\w+)/m.exec(readFileSync(file, 'utf8'))?.[1];
    return Boolean(space) && files.get(dir).some((f) => /\.[cm]?tsx?$/.test(f) && new RegExp(`\\b${space}\\.`).test(stripComments(readFileSync(f, 'utf8'))));
  };

  const usage = new Map();
  for (const [dir, list] of files) {
    const used = new Set();
    for (const file of list) {
      const name = basename(file);
      if (name === 'package.json' || name === 'pnpm-lock.yaml') continue;
      if (CODE.test(name)) for (const p of importedPackages(readFileSync(file, 'utf8'))) used.add(p);
      if (CONFIG.test(name)) for (const p of quotedPackages(readFileSync(file, 'utf8'))) used.add(p);
    }
    // Einstellungen in der package.json selbst (eslintConfig, prettier, jest, browserslist …)
    const { name: _n, dependencies: _d, devDependencies: _v, optionalDependencies: _o, peerDependencies: _p, scripts: _s, pnpm: _m, veit: _w, ...rest } = pkgs.get(dir);
    for (const p of quotedPackages(JSON.stringify(rest))) used.add(p);
    usage.set(dir, used);
  }
  // Pakete der Wurzel sind aus jedem Ordner erreichbar.
  for (const [dir, used] of usage) if (dir !== root) for (const p of used) if (!SECTIONS.some((s) => pkgs.get(dir)[s]?.[p])) usage.get(root).add(p);

  for (const [dir, pkg] of pkgs) {
    const where = relative(root, join(dir, 'package.json'));
    const used = usage.get(dir);
    const names = [...new Set(SECTIONS.flatMap((s) => Object.keys(pkg[s] ?? {})))];
    if (names.length && !existsSync(join(dir, 'node_modules'))) { skipped.push(where); continue; }
    const manifest = new Map(names.map((n) => [n, installed(dir, n, root)]));
    const ok = new Set(names.filter((n) => used.has(n) || binsOf(n, manifest.get(n)).some(calls)));
    for (let grew = true; grew; ) {
      grew = false;
      for (const n of names) {
        if (ok.has(n)) continue;
        const typed = n.startsWith('@types/') && typedPackage(n);
        const forTypes = typed && (typed === 'node' || used.has(typed) || ok.has(typed));
        // Typen mit globalem Namen (`GeoJSON.Feature`, `google.maps`) brauchen keinen Import.
        const forGlobal = typed && globals(dir, n);
        const forPeer = [...ok].some((o) => manifest.get(o)?.peerDependencies?.[n]);
        if (forTypes || forGlobal || forPeer) { ok.add(n); grew = true; }
      }
    }
    const allow = pkg.veit?.unusedDepsAllow ?? {};
    for (const n of names) {
      if (allow[n]) continue;
      if (!ok.has(n)) errors.push(`${where}: ${n} wird nicht benutzt (pnpm remove ${n})`);
      else if (n.startsWith('@types/') && hasTypes(installed(dir, typedPackage(n), root))) errors.push(`${where}: ${n} ist überflüssig, ${typedPackage(n)} bringt seine Typen mit (pnpm remove ${n})`);
    }
    for (const n of Object.keys(allow)) if (!names.includes(n) || (ok.has(n) && !n.startsWith('@types/'))) errors.push(`${where}: Ausnahme für ${n} ist nicht mehr nötig (veit.unusedDepsAllow)`);
  }

  const lockFile = join(root, 'pnpm-lock.yaml');
  if (existsSync(lockFile)) {
    const lock = readFileSync(lockFile, 'utf8');
    const start = lock.indexOf('\npackages:');
    const names = new Set([...lock.slice(start).matchAll(/^ {2}'?(@[^/\s]+\/[^@\s]+|[^@\s'][^@\s]*)@/gm)].map((m) => m[1]));
    const { overrides = {}, patchedDependencies = {}, onlyBuiltDependencies = [], ignoredBuiltDependencies = [] } = rootPkg.pnpm ?? {};
    for (const [field, keys] of Object.entries({ overrides: Object.keys(overrides), patchedDependencies: Object.keys(patchedDependencies), onlyBuiltDependencies, ignoredBuiltDependencies })) {
      for (const key of keys) if (!names.has(overrideTarget(key))) errors.push(`package.json: pnpm.${field} „${key}“ betrifft kein installiertes Paket mehr`);
    }
  }

  // Framework-Pakete, die von den eigenen Paketen aus erreichbar sind (deren devDependencies zählen, pnpm installiert sie mit).
  const byName = new Map(framework.map((dir) => { const pkg = readJson(join(dir, 'package.json')); return [pkg.name, { dir, pkg }]; }));
  const reach = new Set();
  const visit = (pkg) => {
    for (const s of [...SECTIONS, 'peerDependencies']) for (const n of Object.keys(pkg[s] ?? {})) {
      if (byName.has(n) && !reach.has(n)) { reach.add(n); visit(byName.get(n).pkg); }
    }
  };
  for (const pkg of pkgs.values()) visit(pkg);
  // Direkt über den Pfad eingebunden (Alias, tsconfig `paths`, Tests); Kommentare zählen nicht.
  const byFolder = new Map([...byName].map(([n, { dir }]) => [basename(dir), n]));
  const texts = [...pkgs.values()].map((pkg) => JSON.stringify(pkg.scripts ?? {}));
  for (const list of files.values()) for (const file of list) {
    const name = basename(file);
    if (name === 'pnpm-workspace.yaml' || name === 'pnpm-lock.yaml' || name === 'package.json') continue;
    if (CODE.test(name) || CONFIG.test(name) || SHELL.test(name)) texts.push(stripComments(readFileSync(file, 'utf8')).replace(/^\s*#.*$/gm, ''));
  }
  for (const text of texts) for (const m of text.matchAll(/veit-framework\/packages\/([\w-]+)/g)) {
    const n = byFolder.get(m[1]);
    if (n && !reach.has(n)) { reach.add(n); visit(byName.get(n).pkg); }
  }
  const idle = [...byName].filter(([n]) => !reach.has(n)).map(([, { dir }]) => relative(root, dir));
  if (idle.length) errors.push(`pnpm-workspace.yaml bindet ungenutzte Framework-Pakete ein: ${idle.join(', ')}\n    Benutzt: ${[...reach].map((n) => relative(root, byName.get(n).dir)).sort().join(', ')}`);

  if (skipped.length && ![...ownSet].some((dir) => existsSync(join(dir, 'node_modules')))) errors.push('Keine Pakete installiert, erst pnpm install');
  return { errors, skipped, count: [...pkgs.values()].reduce((sum, pkg) => sum + SECTIONS.reduce((n, s) => n + Object.keys(pkg[s] ?? {}).length, 0), 0) };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--root');
  let root = process.cwd();
  while (!existsSync(join(root, 'pnpm-workspace.yaml')) && root !== dirname(root)) root = dirname(root);
  if (root === dirname(root)) root = process.cwd();
  const { errors, skipped, count } = check(i > 0 ? resolve(process.argv[i + 1]) : root);
  if (skipped.length) console.log(`check-unused-deps: nicht installiert, übersprungen: ${skipped.join(', ')}`);
  if (errors.length) {
    console.error(`check-unused-deps: ${errors.length} Funde\n${errors.map((e) => `  ${e}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`check-unused-deps: OK (${count} Pakete)`);
}
