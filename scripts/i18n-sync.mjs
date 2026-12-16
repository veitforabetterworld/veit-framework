#!/usr/bin/env node
/**
 * Meldet die Quelltexte einer App (Kataloge `de` und `en`) an den Textdienst im Konto. Der legt fehlende und veraltete
 * Übersetzungen (fr, es, it, pl, nl, cs) im Hintergrund an. Läuft im Deploy-Workflow nach erfolgreichem Deploy.
 *   --app <key>          Kennung der App (`key` aus veit-konto/config/services.json). Pflicht
 *   --de <datei>         Katalog de: TS/JS-Modul (Export `de`, sonst `default`) oder JSON (auch verschachtelt).
 *                        Default: apps/web/src/i18n/de.ts
 *   --en <datei>         Katalog en, wie --de. Default: apps/web/src/i18n/en.ts
 *   --release <text>     Stand, der mitgemeldet wird. Default: $GITHUB_SHA
 *   --dry-run            Kataloge laden und zählen, nichts senden (geht ohne Schlüssel)
 * Env:
 *   VEIT_I18N_SYNC_KEY   Bearer-Schlüssel der App. Ohne: Hinweis, Exitcode 0 (der Deploy bricht nicht).
 *   VEIT_I18N_URL        Default https://account.plenivo.de/api/v1/service/i18n
 * Exitcode 1 bei kaputten Katalogen, HTTP-Fehlern oder ohne Verbindung.
 *
 * TS-Kataloge lädt Node selbst (Type-Stripping, Node ≥ 22.18); Importe ohne Endung (`./areas/frame.de`) werden zu
 * `.ts` aufgelöst. Geht das nicht (z. B. `enum`), wird `tsx` genommen, wenn das Projekt es hat.
 */
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEFAULT_URL = 'https://account.plenivo.de/api/v1/service/i18n';
const TS_EXTENSIONS = ['.ts', '.mts', '.tsx'];

/** Wie `flattenVeitCatalog` aus @veit/react-i18n: verschachtelt → `bereich.name`. */
export function flattenCatalog(nested, prefix = '') {
  const out = {};
  const walk = (value, path) => {
    if (typeof value === 'string') out[path] = value;
    else if (typeof value === 'number' || typeof value === 'boolean') out[path] = String(value);
    else if (Array.isArray(value)) value.forEach((item, index) => walk(item, path ? `${path}.${index}` : String(index)));
    else if (typeof value === 'object' && value !== null) {
      for (const [key, child] of Object.entries(value)) walk(child, path ? `${path}.${key}` : key);
    }
  };
  walk(nested, prefix);
  return out;
}

let hooksRegistered = false;

/** Relative Importe ohne Endung bzw. mit `.js` für eine `.ts`-Datei auflösen (wie der Bundler der Apps). */
function registerTsResolve() {
  if (hooksRegistered || typeof registerHooks !== 'function') return;
  hooksRegistered = true;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      try {
        return nextResolve(specifier, context);
      } catch (error) {
        if (error?.code !== 'ERR_MODULE_NOT_FOUND' || !/^\.{1,2}\//.test(specifier) || !context.parentURL?.startsWith('file:')) throw error;
        const base = resolve(dirname(fileURLToPath(context.parentURL)), specifier);
        const stem = /\.[cm]?js$/.test(base) ? base.replace(/\.[cm]?js$/, '') : base;
        const candidates = [...TS_EXTENSIONS.map((ext) => stem + ext), ...TS_EXTENSIONS.map((ext) => join(base, `index${ext}`))];
        const found = candidates.find((file) => existsSync(file) && statSync(file).isFile());
        if (!found) throw error;
        return nextResolve(pathToFileURL(found).href, context);
      }
    },
  });
}

/** `tsx` aus dem Projekt (Arbeitsverzeichnis oder neben dem Katalog), sonst `null`. */
async function loadTsx(file) {
  for (const base of [join(process.cwd(), 'package.json'), join(dirname(file), 'package.json')]) {
    try {
      const path = createRequire(base).resolve('tsx/esm/api');
      return await import(pathToFileURL(path).href);
    } catch {
      /* nächster Versuch */
    }
  }
  return null;
}

async function importModule(file) {
  const url = pathToFileURL(file).href;
  const isTs = TS_EXTENSIONS.includes(extname(file));
  let nativeError = null;
  if (!isTs || process.features?.typescript) {
    registerTsResolve();
    try {
      return await import(url);
    } catch (error) {
      if (!isTs) throw error;
      nativeError = error;
    }
  }
  const tsx = await loadTsx(file);
  if (tsx?.tsImport) return tsx.tsImport(url, import.meta.url);
  throw new Error(
    `${file} lässt sich nicht laden (${nativeError?.message ?? 'Node ohne Type-Stripping'}). Node ≥ 22.18 nehmen oder tsx im Projekt installieren.`,
  );
}

/** Lädt einen Katalog (Modul oder JSON) und macht ihn flach. */
export async function loadCatalog(file, exportName) {
  const path = resolve(file);
  if (!existsSync(path)) throw new Error(`${file} fehlt`);
  let data;
  if (extname(path) === '.json') data = JSON.parse(readFileSync(path, 'utf8'));
  else {
    const mod = await importModule(path);
    data = mod[exportName] ?? mod.default;
    if (data === undefined) throw new Error(`${file} exportiert weder \`${exportName}\` noch default`);
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error(`${file}: Katalog ist kein Objekt`);
  const flat = flattenCatalog(data);
  if (Object.keys(flat).length === 0) throw new Error(`${file}: Katalog ist leer`);
  return flat;
}

function parseArgs(argv) {
  const opts = { app: '', de: 'apps/web/src/i18n/de.ts', en: 'apps/web/src/i18n/en.ts', release: process.env.GITHUB_SHA ?? '', dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--dry-run') {
      opts.dryRun = true;
      continue;
    }
    const value = argv[i + 1];
    if (value === undefined) throw new Error(`${flag} braucht einen Wert`);
    if (flag === '--app') opts.app = value;
    else if (flag === '--de') opts.de = value;
    else if (flag === '--en') opts.en = value;
    else if (flag === '--release') opts.release = value;
    else throw new Error(`unbekannte Option ${flag}`);
    i += 1;
  }
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(opts.app)) throw new Error('--app <key> fehlt oder ist ungültig (z. B. --app tracker)');
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const key = process.env.VEIT_I18N_SYNC_KEY?.trim() ?? '';
  if (!key && !opts.dryRun) {
    console.log(`i18n-sync: VEIT_I18N_SYNC_KEY fehlt, Texte von ${opts.app} werden nicht gemeldet (Secret im Repo anlegen).`);
    return 0;
  }
  const de = await loadCatalog(opts.de, 'de');
  const en = await loadCatalog(opts.en, 'en');
  const missingEn = Object.keys(de).filter((name) => !(name in en)).length;
  if (opts.dryRun) {
    console.log(`i18n-sync: ${opts.app}: ${Object.keys(de).length} Schlüssel (de), ${Object.keys(en).length} (en), ${missingEn} ohne en. Nichts gesendet (--dry-run).`);
    return 0;
  }
  const base = (process.env.VEIT_I18N_URL?.trim() || DEFAULT_URL).replace(/\/+$/, '');
  const url = `${base}/${encodeURIComponent(opts.app)}/sync`;
  const body = { source: { de, en }, ...(opts.release ? { release: opts.release } : {}) };
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (error) {
    console.error(`i18n-sync: ${url} nicht erreichbar: ${error?.cause?.message ?? error?.message ?? error}`);
    return 1;
  }
  const text = await response.text();
  if (!response.ok) {
    const hint = response.status === 401 || response.status === 403 ? ' (Schlüssel VEIT_I18N_SYNC_KEY falsch oder nicht für diese App)' : response.status === 404 ? ' (App im Konto unbekannt? services.json)' : '';
    console.error(`i18n-sync: ${url} antwortet ${response.status}${hint}: ${text.slice(0, 500)}`);
    return 1;
  }
  let result = {};
  try {
    result = JSON.parse(text);
  } catch {
    /* Antwort ohne JSON: trotzdem gemeldet */
  }
  const n = (value) => (typeof value === 'number' ? value : '?');
  console.log(
    `i18n-sync: ${opts.app}: ${n(result.keys)} Schlüssel, ${n(result.added)} neu, ${n(result.changed)} geändert, ${n(result.removed)} entfernt, ${n(result.queued)} zur Übersetzung.${missingEn ? ` ${missingEn} ohne en.` : ''}`,
  );
  return 0;
}

// realpath: das Framework ist in den Apps oft ein Symlink oder Submodul.
if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  main().then(
    (code) => process.exit(code),
    (error) => {
      console.error(`i18n-sync: ${error?.message ?? error}`);
      process.exit(1);
    },
  );
}
