#!/usr/bin/env node
/**
 * Prüft die Texte einer App: keine doppelten, keine unbenutzten, keine fehlenden. Jeder Text wird in sechs Sprachen
 * übersetzt, darum gibt es jede Aussage nur einmal.
 *   doppelt    zwei Schlüssel mit gleichem de und en (ohne Rücksicht auf „…“ und Punkt am Ende)
 *   unbenutzt  Schlüssel, der im Repo und im Framework weder wörtlich noch über ein Baumuster (`bereich.${x}`) vorkommt
 *   fehlend    Schlüssel nur in de oder nur in en, leerer Text, `t('x')` ohne Text
 *   Verweise   `aliases` mit unbekanntem Ziel, unbenutzt oder zugleich im Katalog
 *
 *   --root <ordner>    Repo der App. Default: nächster Ordner nach oben mit .git
 *   --de/--en <datei>  Kataloge ab --root. Default: apps/app/src/i18n/{de,en}.ts, sonst locales/{de,en}.json
 *   --aliases <datei>  Default: aliases.ts bzw. aliases.json neben dem Katalog, falls vorhanden
 *   --calls <ordner>   Wo `t('x')` diese Kataloge meint (mehrfach). Default: apps/app/src, bei locales/ auch apps/api/src
 *   --allow-duplicate <schlüssel>  gleicher Text mit anderer Bedeutung, die andere Sprachen trennen (mehrfach)
 * Exitcode 1 bei Funden.
 */
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadCatalog } from './i18n-sync.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.turbo', 'veit-framework', 'test-results', 'playwright-report']);
const CODE = /\.(?:[cm]?[jt]sx?|json|html|sql|py|kt|xml|ya?ml|sh)$/;
const TEST = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Vergleichsform: ohne „…“ am Ende, bei einem einzelnen Satz auch ohne Punkt. Leerzeichen am Rand bleiben („ m“). */
export function sameText(text) {
  const plain = text.replace(/\s*(?:…|\.\.\.)$/, '');
  return /\s/.test(plain.trim()) ? plain.replace(/^([^.]+)\.$/, '$1') : plain;
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else if (entry.isFile() && CODE.test(entry.name) && !TEST.test(entry.name) && statSync(path).size < 3_000_000) out.push(path);
  }
  return out;
}

/** Wo im Quelltext Schlüssel vorkommen: wörtlich (`words`), als Baumuster (`patterns`), als Bereich (`prefixes`), in Aufrufen der App (`calls`, ohne `foreign`). */
export function scanSource(sources) {
  const words = new Set();
  const patterns = new Set();
  const calls = new Map();
  const prefixes = new Set();
  const suffixes = new Set();
  for (const { file, text, foreign } of sources) {
    for (const match of text.matchAll(/[A-Za-z0-9_][A-Za-z0-9_.-]*/g)) {
      words.add(match[0]);
      if (match[0].endsWith('.')) words.add(match[0].replace(/\.+$/, ''));
    }
    // `bereich.${x}_titel`: jedes ${…} steht für beliebigen Text.
    for (const match of text.matchAll(/`([^`\n]*\$\{[^`\n]*)`/g)) {
      const parts = match[1].replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, '\u0001').split('\u0001');
      if (!parts.every((part) => /^[A-Za-z0-9_.-]*$/.test(part)) || parts.join('').replace(/[._-]/g, '').length < 2) continue;
      patterns.add(`^${parts.map(escapeRe).join('.+')}$`);
    }
    // 'bereich.' + x, Präfix-Helfer mit 'bereich_'
    for (const match of text.matchAll(/(?<!startsWith\()['"]([A-Za-z][A-Za-z0-9_.]*[._])['"]/g)) patterns.add(`^${escapeRe(match[1])}.+$`);
    for (const match of text.matchAll(/['"]([A-Za-z][A-Za-z0-9]{2,})['"]\s*\+/g)) patterns.add(`^${escapeRe(match[1])}.+$`);
    for (const match of text.matchAll(/\+\s*['"]([_.]?[A-Za-z][A-Za-z0-9_]{2,})['"]/g)) patterns.add(`^.+${escapeRe(match[1])}$`);
    // Helfer pk('titel') über `${bereich}.${name}`: in dieser Datei zählen wörtliche Namen für jeden Bereich.
    if (/`\$\{[\w.]+\}\.\$\{[\w.]+\}`/.test(text)) for (const match of text.matchAll(/(['"])([a-z][a-z0-9_]*)\1/g)) suffixes.add(match[2]);
    // Alle Texte eines Bereichs: loadLocalePrefix(locale, 'pdf.rechnung')
    for (const match of text.matchAll(/loadLocalePrefix\([^'"\n]*(['"])([\w.]+)\1/g)) prefixes.add(match[2]);
    // Eigenes `t` (z. B. const t = veitAuthT(…)): andere Kataloge
    if (foreign || /\bconst t = (?!useI18n)/.test(text)) continue;
    for (const match of text.matchAll(/(?<![\w.])(?:(?:t|tf|tr|trFormat)\(|serverT\([^,()]+,)\s*(['"])([a-z](?:[A-Za-z0-9_.-]*[A-Za-z0-9_])?)\1\s*[,)]/g)) {
      if (!calls.has(match[2])) calls.set(match[2], file);
    }
  }
  return { words, patterns: [...patterns].map((source) => new RegExp(source)), prefixes: [...prefixes], suffixes, calls };
}

/** Alle Funde als Zeilen; leer = in Ordnung. */
export function findTextProblems({ de, en, aliases = {}, scan, allowDuplicates = [] }) {
  const problems = [];
  const used = (key) =>
    scan.words.has(key) || scan.patterns.some((re) => re.test(key)) || scan.prefixes.some((prefix) => key.startsWith(`${prefix}.`)) || (key.includes('.') && scan.suffixes.has(key.slice(key.lastIndexOf('.') + 1)));

  for (const key of Object.keys(de)) if (!(key in en)) problems.push(`fehlt in en: ${key}`);
  for (const key of Object.keys(en)) if (!(key in de)) problems.push(`fehlt in de: ${key}`);
  for (const [name, catalog] of Object.entries({ de, en })) {
    for (const [key, text] of Object.entries(catalog)) if (!text.trim()) problems.push(`leer in ${name}: ${key}`);
  }
  for (const [key, file] of scan.calls) {
    if (!(key in de) && !Object.hasOwn(aliases, key)) problems.push(`fehlt: ${key} (${file})`);
  }

  const allowed = new Set(allowDuplicates);
  const byText = new Map();
  for (const key of Object.keys(de)) {
    if (allowed.has(key) || !(key in en) || !de[key].trim()) continue;
    const id = `${sameText(de[key])}\u0000${sameText(en[key])}`;
    byText.set(id, [...(byText.get(id) ?? []), key]);
  }
  for (const keys of byText.values()) {
    if (keys.length > 1) problems.push(`doppelt: ${keys.join(', ')} („${de[keys[0]].slice(0, 60)}“)`);
  }

  for (const key of Object.keys(de)) if (!used(key) && !Object.values(aliases).includes(key)) problems.push(`unbenutzt: ${key}`);
  for (const [from, to] of Object.entries(aliases)) {
    if (!(to in de)) problems.push(`Verweis ${from} zeigt auf unbekannten Schlüssel ${to}`);
    if (from in de) problems.push(`Verweis ${from} steht auch im Katalog`);
    else if (!used(from)) problems.push(`Verweis unbenutzt: ${from}`);
  }
  return problems;
}

function repoRoot(start) {
  for (let dir = resolve(start); ; dir = dirname(dir)) {
    if (existsSync(join(dir, '.git'))) return dir;
    if (dirname(dir) === dir) return resolve(start);
  }
}

function parseArgs(argv) {
  const opts = { root: '', de: '', en: '', aliases: '', calls: [], allowDuplicates: [] };
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (value === undefined) throw new Error(`${flag} braucht einen Wert`);
    if (flag === '--root') opts.root = value;
    else if (flag === '--de') opts.de = value;
    else if (flag === '--en') opts.en = value;
    else if (flag === '--aliases') opts.aliases = value;
    else if (flag === '--calls') opts.calls.push(value);
    else if (flag === '--allow-duplicate') opts.allowDuplicates.push(value);
    else throw new Error(`unbekannte Option ${flag}`);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const root = opts.root ? resolve(opts.root) : repoRoot(process.cwd());
  const pick = (given, ...defaults) => (given ? join(root, given) : defaults.map((file) => join(root, file)).find((file) => existsSync(file)));
  const dePath = pick(opts.de, 'apps/app/src/i18n/de.ts', 'locales/de.json');
  const enPath = pick(opts.en, 'apps/app/src/i18n/en.ts', 'locales/en.json');
  if (!dePath || !enPath) throw new Error(`keine Kataloge unter ${root} (--de, --en angeben)`);
  const folder = dirname(dePath);
  const aliasPath = opts.aliases ? join(root, opts.aliases) : [join(folder, 'aliases.ts'), join(folder, 'aliases.json')].find((file) => existsSync(file));

  const [de, en] = [await loadCatalog(dePath, 'de'), await loadCatalog(enPath, 'en')];
  const aliases = aliasPath ? await loadCatalog(aliasPath, 'aliases') : {};
  const catalog = (file) => file.startsWith(folder) && (/(?:^|[./\\-])(?:de|en)\.(?:[cm]?[jt]s|json)$/.test(file) || file === aliasPath);
  const packages = join(here, '../packages');
  const callDirs = (opts.calls.length > 0 ? opts.calls : ['apps/app/src', ...(/\.json$/.test(dePath) ? ['apps/api/src'] : [])]).map((dir) => join(root, dir) + sep);
  const read = (file) => ({ file: relative(root, file), text: readFileSync(file, 'utf8'), foreign: !callDirs.some((dir) => file.startsWith(dir)) });
  // Das Framework meldet Codes wie auth.sso_unavailable, die die App übersetzt; seine eigenen t()-Aufrufe zählen nicht.
  const scan = scanSource([...walk(root).filter((file) => !catalog(file)).map(read), ...walk(packages).map(read)]);

  const problems = findTextProblems({ de, en, aliases, scan, allowDuplicates: opts.allowDuplicates });
  if (problems.length === 0) {
    console.log(`check-i18n-texts: OK (${Object.keys(de).length} Texte)`);
    return 0;
  }
  console.error(`check-i18n-texts: ${problems.length} Funde. Vorhandene Texte wiederverwenden, siehe veit-framework/docs/i18n.md.`);
  for (const problem of problems.slice(0, 80)) console.error(`  ${problem}`);
  if (problems.length > 80) console.error(`  … und ${problems.length - 80} weitere`);
  return 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(
    (code) => process.exit(code),
    (error) => {
      console.error(`check-i18n-texts: ${error instanceof Error ? error.message : error}`);
      process.exit(1);
    },
  );
}
