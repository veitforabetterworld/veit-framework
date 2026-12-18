#!/usr/bin/env node
/**
 * Blockt Dateinamen, die sich im selben Ordner nur in der Groß-/Kleinschreibung unterscheiden, auch bei anderer Endung:
 * Aus `VeitGrid.tsx` und `veitGrid.ts` werden die Importe `./VeitGrid.js` und `./veitGrid.js`, und Windows und macOS
 * lösen beide auf dieselbe Datei auf (tsc: „differs … only in casing“, fehlende Exporte). Reine Logik heißt
 * `veitXyzLogic.ts`.
 *   node check-file-name-casing.mjs [--repo <dir>]...   Default: das Repo im aktuellen Ordner
 * Prüft die versionierten und die zum Commit vorgemerkten Dateien.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Ordner und Name ohne letzte Endung, kleingeschrieben: `a/Foo.test.ts` → `a/foo.test`. */
export function casingKey(file) {
  return stem(file).toLowerCase();
}

function stem(file) {
  return file.replace(/\.[a-z0-9]+$/i, '');
}

/** Gruppen von Dateien mit gleichem Schlüssel, aber verschiedener Schreibweise. */
export function casingCollisions(files) {
  const groups = new Map();
  for (const file of files) {
    const key = casingKey(file);
    groups.set(key, [...(groups.get(key) ?? []), file]);
  }
  // gleiche Schreibweise mit anderer Endung (veit-health.service/.timer, Foo.tsx/Foo.css) ist kein Problem
  return [...groups.values()].filter((list) => new Set(list.map(stem)).size > 1).map((list) => list.sort());
}

const GIT_REPO_ENV = new Set(['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE', 'GIT_PREFIX', 'GIT_OBJECT_DIRECTORY', 'GIT_COMMON_DIR']);

function main(argv) {
  const repos = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--repo' && argv[i + 1]) {
      repos.push(argv[i + 1]);
      i += 1;
    } else {
      console.error(`check-file-name-casing: unbekannte Option ${argv[i]}`);
      return 1;
    }
  }
  if (repos.length === 0) repos.push('.');
  let failed = false;
  for (const repo of repos) {
    // Im Hook setzt git GIT_INDEX_FILE, GIT_DIR … des Host-Repos (relativ); für ein anderes Repo (Submodul) weglassen.
    const env = repo === '.' ? process.env : Object.fromEntries(Object.entries(process.env).filter(([k]) => !GIT_REPO_ENV.has(k)));
    const lines = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', env }).split('\n').filter(Boolean);
    const deleted = new Set(lines('diff', '--cached', '--name-only', '--diff-filter=D'));
    const files = new Set([...lines('ls-files'), ...lines('diff', '--cached', '--name-only', '--diff-filter=ACR')]);
    for (const group of casingCollisions([...files].filter((file) => !deleted.has(file)))) {
      failed = true;
      console.error(`check-file-name-casing (${repo}): nur in der Schreibweise verschieden: ${group.join(', ')}`);
    }
  }
  if (failed) console.error('Umbenennen, z. B. reine Logik in veitXyzLogic.ts: Windows und macOS unterscheiden Groß-/Kleinschreibung nicht.');
  return failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exit(main(process.argv.slice(2)));
}
