#!/usr/bin/env node
/**
 * Sprache und Texte kommen nur aus @veit/react-i18n (`createVeitI18n` in `src/i18n/index.ts`, Texte vom Textdienst im
 * Konto). Meldet Fundstellen, die nach einem eigenen Weg aussehen:
 * - Abruf von `/locales` (fetch, fetchJson, …): Texte vom eigenen Server,
 * - eigene Provider/Contexts für die Sprache (`LocaleContext`, `LanguageProvider`, `createContext` dafür),
 * - Katalog-Importe (`i18n/de`, `locales/de.json`, …) außerhalb von `src/i18n/` (`import type` ist erlaubt),
 * - `createVeitI18n` ohne `app`,
 * - Rückgabe des Schlüssels als Text (`t(key) ?? key`, `messages[key] || key`, `value ?? key;`, `defaultValue: key`),
 * - die alte Übersetzungspipeline (inoffizieller Google-Übersetzer).
 *   --src <dir>        Wurzel, wiederholbar. Default: src (relativ zum Arbeitsverzeichnis)
 *   --i18n-dir <rel>   Ordner der Kataloge relativ zur Wurzel. Default: i18n
 *   --files <list>     nur diese Dateien prüfen (Pfade relativ zum Arbeitsverzeichnis, mit Komma oder je Flag);
 *                      Dateien außerhalb der Wurzeln zählen nicht (für den pre-commit-Hook)
 * Exitcode 1 bei Fundstellen. Eine Zeile mit `i18n-central-ignore` (mit Begründung) wird übersprungen.
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const IGNORE = 'i18n-central-ignore';
const EXTENSIONS = /\.(m?[jt]sx?)$/;
const LOCALE_NAME = '(?:Locale|Language|Lang|I18n|Translation|Translations)';

const RULES = [
  {
    re: /\b(?:fetch|fetchJson|apiFetch|getJson|request|get)\s*(?:<[^()]*>)?\(\s*[`'"][^`'"]*\/locales\b/,
    text: 'Texte per /locales abrufen (Texte kommen aus @veit/react-i18n)',
  },
  {
    re: new RegExp(`\\b(?:const|let|var)\\s+\\w*${LOCALE_NAME}\\w*\\s*(?::[^=]+)?=\\s*(?:React\\.)?createContext\\b`),
    text: 'eigener Context für die Sprache (useI18n/useVeitLocale nehmen)',
  },
  {
    re: new RegExp(`\\b(?:function|class)\\s+\\w*${LOCALE_NAME}\\w*Provider\\b|\\b(?:const|let)\\s+\\w*${LOCALE_NAME}\\w*Provider\\s*(?::[^=]+)?=`),
    text: 'eigener Provider für die Sprache (I18nProvider aus createVeitI18n nehmen)',
  },
  {
    re: /\b(?:t|tr|tf|translate|i18n\.t)\(\s*(\w+)\s*\)\s*(?:\?\?|\|\|)\s*\1\b/,
    text: 'Schlüssel als Text (fehlende Texte macht @veit/react-i18n leer, nie zum Schlüssel)',
  },
  {
    re: /\b\w*(?:messages|catalog|dict|dictionary|translations|texts|strings|bundle|locale)\w*\s*\[\s*(\w+)\s*\]\s*(?:\?\?|\|\|)\s*\1\b/i,
    text: 'Schlüssel als Text (fehlende Texte macht @veit/react-i18n leer, nie zum Schlüssel)',
  },
  {
    re: /(?:\?\?|\|\|)\s*(?:key|msgKey|messageKey|i18nKey|translationKey)\s*[;,)}\]]|\bdefaultValue\s*:\s*key\b/,
    text: 'Schlüssel als Text (fehlende Texte macht @veit/react-i18n leer, nie zum Schlüssel)',
  },
  {
    re: /translate\.google(?:apis)?\.com|translate_a\/|['"]@vitalets\/google-translate-api['"]|['"]google-translate-api(?:-x)?['"]/,
    text: 'alte Übersetzungspipeline (Übersetzungen macht der Textdienst im Konto)',
  },
];

/** Import-Pfade, die nach einem Katalog aussehen. */
const CATALOG_SPECIFIER =
  /(?:^|\/)i18n\/(?:(?:de|en|fr|es|it|pl|nl|cs)(?:\.[cm]?[jt]s|\.json)?|areas\/.*)$|(?:^|\/)locales\/[^/]*\.json$|(?:^|\/)locales\/$/;
/** Statische Importe (`import … from '…'`, `export … from '…'`) mit Angabe, ob nur Typen geholt werden. */
const STATIC_IMPORT = /\b(import|export)\s+(type\s+)?([^'";]*?)\s*from\s*['"]([^'"]+)['"]/g;
const DYNAMIC_IMPORT = /\b(?:import|require)\(\s*[`'"]([^`'"]*)/g;

/** Verfolgt `createVeitI18n(` bis zur schließenden Klammer und prüft, ob `app` übergeben wird. */
function createWithoutApp(text) {
  const lines = [];
  const re = /\bcreateVeitI18n\s*(?:<[^()]*>)?\(/g;
  let match;
  while ((match = re.exec(text))) {
    let depth = 1;
    let i = re.lastIndex;
    for (; i < text.length && depth > 0; i += 1) {
      if (text[i] === '(') depth += 1;
      else if (text[i] === ')') depth -= 1;
    }
    const args = text.slice(re.lastIndex, i - 1);
    // Aufruf mit Objekt: `app: …` oder Kurzform `{ app, … }`; mit Variable (`createVeitI18n(options)`) lässt sich das nicht sehen.
    if (args.trim().startsWith('{') && !/(?:^|[{,\s])app\s*(?::|,|\})/.test(args)) {
      lines.push(text.slice(0, match.index).split('\n').length);
    }
  }
  return lines;
}

/** Fundstellen einer Datei als `rel:zeile: text`. `inI18nDir`: Datei liegt im Katalogordner. */
export function checkI18nCentralText(rel, content, inI18nDir) {
  const findings = [];
  const lines = content.split('\n');
  const add = (line, text) => {
    if (!(lines[line - 1] ?? '').includes(IGNORE)) findings.push(`${rel}:${line}: ${text}`);
  };
  lines.forEach((line, index) => {
    if (line.includes(IGNORE)) return;
    for (const rule of RULES) {
      if (rule.re.test(line)) {
        findings.push(`${rel}:${index + 1}: ${rule.text}`);
        break;
      }
    }
  });
  if (!inI18nDir) {
    const lineOf = (offset) => content.slice(0, offset).split('\n').length;
    for (const match of content.matchAll(STATIC_IMPORT)) {
      const [, , typeOnly, clause, specifier] = match;
      if (typeOnly || !CATALOG_SPECIFIER.test(specifier)) continue;
      // `import { type A, type B } from …` holt auch nur Typen.
      const names = /^\{([^}]*)\}$/.exec(clause.trim());
      if (names && names[1].split(',').every((name) => !name.trim() || /^type\s/.test(name.trim()))) continue;
      add(lineOf(match.index), `Katalog ${specifier} außerhalb von src/i18n importieren (useI18n/tr nehmen)`);
    }
    for (const match of content.matchAll(DYNAMIC_IMPORT)) {
      if (CATALOG_SPECIFIER.test(match[1])) add(lineOf(match.index), `Katalog ${match[1]} außerhalb von src/i18n laden (useI18n/tr nehmen)`);
    }
  }
  for (const line of createWithoutApp(content)) add(line, 'createVeitI18n ohne app (Kennung beim Textdienst)');
  return [...new Set(findings)];
}

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== 'node_modules' && name !== 'dist' && !name.startsWith('.')) walk(path, out);
    } else if (EXTENSIONS.test(name) && !/\.(test|spec)\.[cm]?[jt]sx?$/.test(name) && !name.endsWith('.d.ts')) out.push(path);
  }
  return out;
}

/** Fundstellen unter `root` (oder nur in `files`, absolute Pfade) als `datei:zeile: text`. */
export function findI18nCentral(root, { i18nDir = 'i18n', files = null } = {}) {
  const findings = [];
  const catalogDir = resolve(root, i18nDir) + sep;
  const list = files ? files.filter((file) => file.startsWith(resolve(root) + sep) && EXTENSIONS.test(file) && existsSync(file)) : walk(root, []);
  for (const path of list) {
    const rel = relative(root, path).replaceAll('\\', '/');
    findings.push(...checkI18nCentralText(rel, readFileSync(path, 'utf8'), path.startsWith(catalogDir)));
  }
  return findings;
}

function main() {
  const roots = [];
  const files = [];
  let i18nDir = 'i18n';
  let onlyFiles = false;
  for (let i = 2; i < process.argv.length; i += 1) {
    const flag = process.argv[i];
    const value = process.argv[i + 1];
    if (value === undefined) {
      console.error(`check-i18n-central: ${flag} braucht einen Wert`);
      process.exit(1);
    }
    if (flag === '--src') roots.push(resolve(value));
    else if (flag === '--i18n-dir') i18nDir = value;
    else if (flag === '--files') {
      onlyFiles = true;
      files.push(...value.split(',').filter(Boolean).map((file) => resolve(file)));
    } else {
      console.error(`check-i18n-central: unbekannte Option ${flag}`);
      process.exit(1);
    }
    i += 1;
  }
  if (roots.length === 0) roots.push(resolve('src'));
  const findings = [];
  for (const root of roots) {
    if (!existsSync(root)) {
      console.error(`check-i18n-central: ${root} fehlt`);
      process.exit(1);
    }
    findings.push(...findI18nCentral(root, { i18nDir, files: onlyFiles ? files : null }).map((line) => `${relative(process.cwd(), root) || '.'}/${line}`));
  }
  if (findings.length > 0) {
    console.error('check-i18n-central: Sprache und Texte nur über @veit/react-i18n (siehe veit-framework/docs/i18n.md):');
    for (const line of findings) console.error(`  ${line}`);
    console.error(`Ausnahme nur mit Begründung: // ${IGNORE}: …`);
    process.exit(1);
  }
}

// realpath: das Framework ist in den Apps oft ein Symlink oder Submodul.
if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) main();
