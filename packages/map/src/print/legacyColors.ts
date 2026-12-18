/**
 * html2canvas 1.4 kennt nur sRGB-Farben (`rgb()`, `#…`). Tailwind 4 und moderne Themes liefern berechnete Werte wie
 * `oklch(…)`, `oklab(…)`, `color-mix(…)` oder `color(srgb …)` (z. B. `bg-card/95`); dann bricht die Aufnahme mit
 * „unsupported color function“ ab. Vor dem Rastern werden solche Werte in der Kopie durch `rgba()` ersetzt.
 */

const MODERN_COLOR_FN = /\b(?:oklch|oklab|lch|lab|hwb|color-mix|color|light-dark)\(/i;

/** Enthält der Wert eine Farbfunktion, die html2canvas nicht lesen kann? */
export function hasModernColor(value: string): boolean {
  return MODERN_COLOR_FN.test(value);
}

/**
 * Jede moderne Farbfunktion in `value` (auch verschachtelt, z. B. in `box-shadow`) durch `convert(fn)` ersetzen.
 * Klammern werden gezählt, damit `color-mix(in oklab, oklch(…) 95%, transparent)` als Ganzes ersetzt wird.
 */
export function replaceModernColors(value: string, convert: (colorFunction: string) => string): string {
  let out = '';
  let i = 0;
  while (i < value.length) {
    const match = MODERN_COLOR_FN.exec(value.slice(i));
    if (!match) {
      out += value.slice(i);
      break;
    }
    const start = i + match.index;
    out += value.slice(i, start);
    let depth = 0;
    let end = start + match[0].length - 1;
    for (; end < value.length; end++) {
      if (value[end] === '(') depth++;
      else if (value[end] === ')' && --depth === 0) break;
    }
    out += convert(value.slice(start, end + 1));
    i = end + 1;
  }
  return out;
}

/** Farbe über einen 1×1-Canvas in `rgba()` umrechnen (der Browser kennt alle Farbräume). */
export function makeCanvasColorConverter(doc: Document): (color: string) => string {
  const canvas = doc.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const cache = new Map<string, string>();
  return (color) => {
    const hit = cache.get(color);
    if (hit) return hit;
    let out = 'rgba(0, 0, 0, 0)';
    if (ctx) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000';
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      out = `rgba(${r}, ${g}, ${b}, ${Math.round(((a ?? 0) / 255) * 1000) / 1000})`;
    }
    cache.set(color, out);
    return out;
  };
}

const COLOR_PROPERTIES = [
  'color',
  'background-color',
  'background-image',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'outline-color',
  'text-decoration-color',
  'box-shadow',
  'text-shadow',
  'fill',
  'stroke',
] as const;

/**
 * In der Kopie von html2canvas (`onclone`) alle modernen Farbwerte unter `root` als Inline-Stil in `rgba()` setzen.
 * Gelesen wird der berechnete Stil der Kopie (Klassen und Variablen sind dort schon aufgelöst).
 */
export function inlineLegacyColors(root: Element): void {
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  if (!view) return;
  const convert = makeCanvasColorConverter(doc);
  const nodes = [root, ...root.querySelectorAll('*')];
  for (const node of nodes) {
    const el = node as HTMLElement | SVGElement;
    if (!el.style) continue;
    const cs = view.getComputedStyle(el);
    for (const prop of COLOR_PROPERTIES) {
      const value = cs.getPropertyValue(prop);
      if (value && hasModernColor(value)) el.style.setProperty(prop, replaceModernColors(value, convert));
    }
  }
}
