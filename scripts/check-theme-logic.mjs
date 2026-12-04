#!/usr/bin/env node
/**
 * Projekte haben keine eigene Theme-Logik: hell/dunkel/System kommt aus @veit/react-theme (VeitThemeProvider,
 * VeitThemeSwitch, Boot-Skript). Meldet Fundstellen, die nach eigener Umsetzung aussehen:
 * prefers-color-scheme, data-theme oder color-scheme per JS setzen, theme-color per JS setzen.
 *   --src <dir>     Wurzel, wiederholbar. Default: src (relativ zum Arbeitsverzeichnis)
 *   --allow <rel>   Datei relativ zur Wurzel überspringen, wiederholbar
 *   --strict        Exitcode 1 bei Fundstellen (sonst nur Warnung, Exitcode 0)
 * Eine Zeile mit `theme-logic-ignore` wird übersprungen (z. B. ein Karten-Stil, der nur `resolved` liest).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RULES = [
  { re: /prefers-color-scheme/, text: 'prefers-color-scheme abfragen' },
  { re: /setAttribute\(\s*['"]data-theme['"]/, text: 'data-theme selbst setzen' },
  { re: /dataset\.theme\s*=/, text: 'data-theme selbst setzen' },
  { re: /\.style\.colorScheme\s*=/, text: 'color-scheme selbst setzen' },
  { re: /meta\[name=["']?theme-color/, text: 'theme-color selbst setzen' },
  { re: /classList\.(add|remove|toggle)\(\s*['"](light|dark)['"]/, text: 'Klasse light/dark selbst setzen' },
];
const EXTENSIONS = /\.(m?[jt]sx?|css)$/;

/** Fundstellen unter `root` als `datei:zeile: text`. */
export function findThemeLogic(root, allow = new Set()) {
  const findings = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) {
        if (name !== 'node_modules' && name !== 'dist' && !name.startsWith('.')) walk(path);
        continue;
      }
      if (!EXTENSIONS.test(name) || /\.test\.[jt]sx?$/.test(name)) continue;
      const rel = relative(root, path).replaceAll('\\', '/');
      if (allow.has(rel)) continue;
      const lines = readFileSync(path, 'utf8').split('\n');
      lines.forEach((line, index) => {
        if (line.includes('theme-logic-ignore')) return;
        for (const rule of RULES) {
          // In CSS ist prefers-color-scheme ebenso eigene Theme-Logik; data-theme-Selektoren in CSS sind erlaubt.
          if (name.endsWith('.css') && rule.re.source !== 'prefers-color-scheme') continue;
          if (rule.re.test(line)) findings.push(`${rel}:${index + 1}: ${rule.text}`);
        }
      });
    }
  };
  walk(root);
  return findings;
}

function main() {
  const roots = [];
  const allow = new Set();
  let strict = false;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const flag = args[i];
    if (flag === '--strict') {
      strict = true;
      continue;
    }
    const value = args[i + 1];
    if (value === undefined || !['--src', '--allow'].includes(flag)) {
      console.error(`check-theme-logic: unbekannte Option oder fehlender Wert: ${flag}`);
      process.exit(1);
    }
    if (flag === '--src') roots.push(resolve(value));
    else allow.add(value.replaceAll('\\', '/'));
    i += 1;
  }
  if (roots.length === 0) roots.push(resolve('src'));
  const findings = roots.flatMap((root) => findThemeLogic(root, allow));
  if (findings.length === 0) return;
  const header = 'Eigene Theme-Logik gefunden; bitte @veit/react-theme nutzen (siehe veit-framework/packages/react-theme/README.md):';
  console[strict ? 'error' : 'warn'](`${header}\n${findings.map((f) => `  ${f}`).join('\n')}`);
  if (strict) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
