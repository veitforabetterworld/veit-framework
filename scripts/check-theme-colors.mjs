#!/usr/bin/env node
/**
 * Farbwerte gegen das Theme prüfen. Zwei Prüfungen, die `no-custom-css.mjs` mit aufruft:
 *
 * 1. Brand-Datei (`checkBrandTokens`): Werte der Tokens je Modus. Dunkel ist `:root`, hell `[data-theme="light"]`
 *    (erbt alles, was der Block nicht überschreibt).
 *    - Eine Fläche (Name `--background`, `--card`, `--popover`, `--sheet`, `--panel`, `--surface`, `--canvas`,
 *      `--stage`, `--backdrop`, `--bg` oder `--<gruppe>-<eines davon>`) ist im hellen Modus dunkel
 *      (relative Luminanz unter 0,2).
 *    - Ein Paar `--x` / `--x-foreground` (bei Flächen auch `--x-text`) liegt in einem Modus unter WCAG AA (4,5:1).
 *    Halbtransparente Werte werden über `--background` des Modus gelegt, Schrift über ihre Fläche.
 *    `--warning` ist im Framework eine Tönung (`bg-warning/10 text-warning-foreground`, VeitStatusBadge); das Paar
 *    wird deshalb auf 10 % Warnfarbe über `--background` gemessen.
 *    Werte, die sich nicht auflösen lassen (z. B. `color-mix()`, `oklch()`), bleiben ungeprüft.
 *
 * 2. Code (`findColorLiterals`): Hex-, rgb()- und hsl()-Literale in Strings von `.ts`/`.tsx` sowie `0xRRGGBB` an
 *    Farbstellen (`new Color(0x…)`, `color={0x…}`, `setHex(0x…)`). Farben gehören als Token in die Brand-Datei;
 *    im Code liest man sie über die Tailwind-Klasse oder `getComputedStyle`.
 *
 * Ausnahme: `theme-color-ignore` in derselben Zeile oder der Zeile direkt davor, am besten mit Grund, z. B.
 *   --shop-lidl: #ffd500; /* theme-color-ignore: Markenfarbe, in beiden Modi gleich *\/
 *   <meshStandardMaterial color="#b98a5a" /> {/* theme-color-ignore: Holz, unabhängig vom Theme *\/}
 * In der Brand-Datei gilt die Marke für den Token in diesem Block; bei einem Paar reicht sie an einem der beiden.
 *
 * CLI: node check-theme-colors.mjs --src <dir> [--brand <rel>]…  (ohne --brand: alle .css unter src außer tailwind.css)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const IGNORE_MARK = 'theme-color-ignore';
export const LIGHT_SURFACE_MIN_LUMINANCE = 0.2;
export const MIN_CONTRAST = 4.5;

/** Flächen, die das Framework nur als Tönung mit dieser Deckkraft einsetzt. */
const TINT_SURFACES = new Map([['--warning', 0.1]]);
const SURFACE_RE = /^--(?:[a-z0-9-]+-)?(?:background|bg|card|popover|sheet|panel|surface|canvas|stage|backdrop)$/;
const NAMED = { white: [255, 255, 255, 1], black: [0, 0, 0, 1], transparent: [0, 0, 0, 0] };

/** Farbe als [r, g, b, a] (r/g/b 0–255, a 0–1) oder null, wenn nicht auflösbar. */
export function parseColor(value) {
  const v = value.trim().toLowerCase();
  if (NAMED[v]) return NAMED[v];
  let m = /^#([0-9a-f]{3,8})$/.exec(v);
  if (m) {
    let hex = m[1];
    if (hex.length === 3 || hex.length === 4) hex = [...hex].map((c) => c + c).join('');
    if (hex.length !== 6 && hex.length !== 8) return null;
    const n = (i) => parseInt(hex.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), hex.length === 8 ? n(6) / 255 : 1];
  }
  m = /^(rgba?|hsla?)\(([^)]*)\)$/.exec(v);
  if (!m) return null;
  const parts = m[2].split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3) return null;
  const alpha = parts[3] === undefined ? 1 : parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
  if (m[1].startsWith('rgb')) {
    const ch = parts.slice(0, 3).map((p) => (p.endsWith('%') ? (parseFloat(p) * 255) / 100 : parseFloat(p)));
    if (ch.some(Number.isNaN)) return null;
    return [...ch, alpha];
  }
  const h = (((parseFloat(parts[0]) % 360) + 360) % 360) / 360;
  const s = parseFloat(parts[1]) / 100;
  const l = parseFloat(parts[2]) / 100;
  if ([h, s, l].some(Number.isNaN)) return null;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [hue(h + 1 / 3) * 255, hue(h) * 255, hue(h - 1 / 3) * 255, alpha];
}

/** `top` mit seiner Deckkraft über die deckende Farbe `under` legen. */
function over(top, under) {
  const a = top[3];
  return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1);
}

/** Relative Luminanz nach WCAG 2.x. */
export function luminance([r, g, b]) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const lineAt = (text, index) => text.slice(0, index).split('\n').length;

/** Deklarationen je Block: { mode: 'dark'|'light', tokens: Map<name, {value, line, ignored}> }[] */
function parseBrandBlocks(raw) {
  const text = raw.replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const marked = (line) => lines[line - 1]?.includes(IGNORE_MARK) || lines[line - 2]?.includes(IGNORE_MARK);
  // Kommentare durch Leerzeichen ersetzen, damit Positionen (und Zeilen) stimmen.
  const plain = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const blocks = [];
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let match;
  while ((match = ruleRe.exec(plain))) {
    const selectors = match[1].split(',').map((s) => s.trim().replace(/'/g, '"').replace(/\s+/g, ''));
    let mode = null;
    if (selectors.some((s) => s === '[data-theme="light"]' || s === ':root[data-theme="light"]')) mode = 'light';
    else if (selectors.some((s) => s === ':root' || s === '[data-theme="dark"]' || s === ':root[data-theme="dark"]')) mode = 'dark';
    if (!mode) continue;
    const bodyStart = match.index + match[0].indexOf('{') + 1;
    const tokens = new Map();
    const declRe = /(--[\w-]+)\s*:\s*([^;]*)/g;
    let decl;
    while ((decl = declRe.exec(match[2]))) {
      const line = lineAt(plain, bodyStart + decl.index);
      tokens.set(decl[1], { value: decl[2].trim(), line, ignored: marked(line) });
    }
    blocks.push({ mode, tokens });
  }
  return blocks;
}

/** Meldungen für eine Brand-Datei als `datei:zeile: text`. */
export function checkBrandTokens(text, rel = 'brand.css') {
  const blocks = parseBrandBlocks(text);
  const dark = new Map();
  const lightOnly = new Map();
  for (const block of blocks) {
    for (const [name, token] of block.tokens) {
      if (block.mode === 'dark') dark.set(name, token);
      else lightOnly.set(name, token);
    }
  }
  if (lightOnly.size === 0 && dark.size === 0) return [];
  const modes = [
    { label: 'dunkel', tokens: dark, base: [0, 0, 0, 1] },
    { label: 'hell', tokens: new Map([...dark, ...lightOnly]), base: [255, 255, 255, 1] },
  ];
  const findings = [];
  for (const mode of modes) {
    const resolveValue = (name, depth = 0) => {
      const token = mode.tokens.get(name);
      if (!token || depth > 8) return null;
      const ref = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(token.value);
      if (ref) return resolveValue(ref[1], depth + 1) ?? (ref[2] ? parseColor(ref[2]) : null);
      return parseColor(token.value);
    };
    const bgRaw = resolveValue('--background');
    const page = bgRaw ? over(bgRaw, mode.base) : mode.base;
    const surfaceColor = (name) => {
      const c = resolveValue(name);
      if (!c) return null;
      if (TINT_SURFACES.has(name)) return over([c[0], c[1], c[2], c[3] * TINT_SURFACES.get(name)], page);
      return over(c, name === '--background' ? mode.base : page);
    };

    for (const [name, token] of mode.tokens) {
      if (mode.label === 'hell' && SURFACE_RE.test(name) && !token.ignored) {
        const c = surfaceColor(name);
        if (c && luminance(c) < LIGHT_SURFACE_MIN_LUMINANCE) {
          findings.push(
            `${rel}:${token.line}: Fläche ${name} ist im hellen Modus dunkel (Luminanz ${luminance(c).toFixed(2)} < ${LIGHT_SURFACE_MIN_LUMINANCE}); hellen Wert in [data-theme="light"] setzen oder ${IGNORE_MARK} mit Grund`,
          );
        }
      }
      const fg = /^(--[\w-]+?)-(foreground|text)$/.exec(name);
      if (!fg) continue;
      const surfaceName = fg[1];
      if (fg[2] === 'text' && !SURFACE_RE.test(surfaceName)) continue;
      const surfaceToken = mode.tokens.get(surfaceName);
      if (!surfaceToken || token.ignored || surfaceToken.ignored) continue;
      const surface = surfaceColor(surfaceName);
      const text = resolveValue(name);
      if (!surface || !text) continue;
      const ratio = contrast(over(text, surface), surface);
      if (ratio < MIN_CONTRAST) {
        findings.push(
          `${rel}:${token.line}: ${name} auf ${surfaceName} hat im ${mode.label === 'hell' ? 'hellen' : 'dunklen'} Modus nur ${ratio.toFixed(2)}:1 (WCAG AA ${MIN_CONTRAST}:1)`,
        );
      }
    }
  }
  return [...new Set(findings)];
}

/** String-Literale mit Startzeile, Kommentare übersprungen. */
function stringLiterals(text) {
  const found = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (ch === '/' && text[i + 1] === '/') {
      const end = text.indexOf('\n', i);
      i = end < 0 ? n : end;
      continue;
    }
    if (ch === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end < 0 ? n : end + 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const start = i;
      let content = '';
      i += 1;
      while (i < n && text[i] !== ch) {
        if (text[i] === '\\') {
          content += text.slice(i, i + 2);
          i += 2;
          continue;
        }
        if (ch !== '`' && text[i] === '\n') break; // JSX-Text mit Apostroph, kein String
        if (ch === '`' && text[i] === '$' && text[i + 1] === '{') {
          let depth = 0;
          for (; i < n; i++) {
            if (text[i] === '{') depth += 1;
            else if (text[i] === '}' && --depth === 0) break;
          }
          content += ' ';
          i += 1;
          continue;
        }
        content += text[i];
        i += 1;
      }
      if (i < n && text[i] === ch) found.push({ content, offset: start + 1 });
      i += 1;
      continue;
    }
    i += 1;
  }
  return found;
}

const HEX_IN_STRING = /(?<![\w/&#-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
const FUNC_IN_STRING = /\b(?:rgba?|hsla?)\(/g;
const HEX_NUMBER = /(?:\bColor\(\s*|\bsetHex\(\s*|\bcolor\s*[=:]\s*\{?\s*|\bargs=\{\[\s*)(0x[0-9a-fA-F]{6})\b/g;

/** Farbliterale in TS/TSX-Quelltext als `datei:zeile: text`. */
export function findColorLiterals(text, rel) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const marked = (line) => lines[line - 1]?.includes(IGNORE_MARK) || lines[line - 2]?.includes(IGNORE_MARK);
  const findings = [];
  const report = (offset, literal) => {
    const line = lineAt(text, offset);
    if (marked(line)) return;
    findings.push(`${rel}:${line}: Farbwert im Code (${literal}); als Token in die Brand-Datei oder ${IGNORE_MARK} mit Grund`);
  };
  for (const { content, offset } of stringLiterals(text)) {
    for (const re of [HEX_IN_STRING, FUNC_IN_STRING]) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(content))) {
        const literal = re === FUNC_IN_STRING ? content.slice(m.index, content.indexOf(')', m.index) + 1 || undefined) : m[0];
        report(offset + m.index, literal);
      }
    }
  }
  HEX_NUMBER.lastIndex = 0;
  let m;
  while ((m = HEX_NUMBER.exec(text))) report(m.index + m[0].length - m[1].length, m[1]);
  return findings;
}

/** Alle .ts/.tsx unter `root` (ohne Tests, node_modules, dist). */
export function findColorLiteralsIn(root) {
  const findings = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) {
        if (name !== 'node_modules' && name !== 'dist' && !name.startsWith('.')) walk(path);
        continue;
      }
      if (!/\.tsx?$/.test(name) || /\.(test|spec)\.tsx?$/.test(name) || name.endsWith('.d.ts')) continue;
      findings.push(...findColorLiterals(readFileSync(path, 'utf8'), relative(root, path).replaceAll('\\', '/')));
    }
  };
  walk(root);
  return findings;
}

function main() {
  let src = resolve('src');
  const brands = [];
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 2) {
    const [flag, value] = [args[i], args[i + 1]];
    if (value === undefined || !['--src', '--brand'].includes(flag)) {
      console.error(`check-theme-colors: unbekannte Option oder fehlender Wert: ${flag}`);
      process.exit(1);
    }
    if (flag === '--src') src = resolve(value);
    else brands.push(value.replaceAll('\\', '/'));
  }
  if (brands.length === 0) {
    const walk = (dir) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
          if (name !== 'node_modules' && name !== 'dist' && !name.startsWith('.')) walk(path);
        } else if (name.endsWith('.css') && name !== 'tailwind.css') brands.push(relative(src, path).replaceAll('\\', '/'));
      }
    };
    walk(src);
  }
  const findings = [
    ...brands.flatMap((rel) => checkBrandTokens(readFileSync(join(src, rel), 'utf8'), rel)),
    ...findColorLiteralsIn(src),
  ];
  if (findings.length === 0) return;
  console.error(`Farbwerte passen nicht zum Theme (siehe veit-framework/docs/theme-tokens.md):\n${findings.map((f) => `  ${f}`).join('\n')}`);
  process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
