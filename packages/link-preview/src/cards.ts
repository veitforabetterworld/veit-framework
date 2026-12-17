/**
 * Vorschaubilder 1200×630 (Open Graph, Twitter `summary_large_image`) in einheitlichem Aufbau: links Marke, Titel und
 * Untertitel, rechts ein Bild (Datei, data:-URL oder SVG) oder eigenes HTML. Gerendert mit Chromium aus playwright-core
 * der App (einmalig `pnpm exec playwright-core install chromium`). Die Bilder
 * entstehen auf dem Entwicklerrechner und liegen dann unter public/ im Projekt; die CI braucht keinen Browser.
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { escapeHtml } from "./linkPreview.js";

export const LINK_PREVIEW_CARD_WIDTH = 1200;
export const LINK_PREVIEW_CARD_HEIGHT = 630;

export type LinkPreviewCard = {
  /** Dateiname im Zielordner, `.jpg` (Standard, kleiner) oder `.png`. */
  file: string;
  title: string;
  subtitle?: string;
  /** Rechte Fläche: Pfad zu einer Bilddatei, data:-URL oder SVG-Markup (`<svg …>`). */
  image?: string;
  /** Statt `image`: eigenes HTML für die rechte Fläche (560×630). */
  art?: string;
  /** Bild randlos bis an den Rand (Fotos) statt eingepasst mit Abstand (freigestellte Objekte). */
  imageCover?: boolean;
};

export type LinkPreviewCardFont = { family: string; file: string; weight?: string };

export type LinkPreviewCardTheme = {
  /** Zeile über dem Titel, meist der Name der App. */
  brand: string;
  /** Logo (Pfad zu SVG/PNG oder SVG-Markup), quadratisch. */
  logo?: string;
  background: string;
  foreground: string;
  muted: string;
  accent: string;
  /** Zweite Farbe für den Verlauf im Hintergrund, Standard `accent`. */
  glow?: string;
  fontFamily?: string;
  fonts?: LinkPreviewCardFont[];
};

const MIME: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};

/** Datei als data:-URL; Markup und URLs bleiben, wie sie sind. */
export function toDataUrl(source: string): string {
  if (source.startsWith("data:") || source.trimStart().startsWith("<") || /^https?:/i.test(source)) return source;
  const mime = MIME[extname(source).toLowerCase()];
  if (!mime) throw new Error(`link-preview: unbekannter Dateityp ${source}`); // i18n-ignore: Build-Fehler
  return `data:${mime};base64,${readFileSync(source).toString("base64")}`;
}

const media = (source: string, className: string) =>
  source.trimStart().startsWith("<") ? `<div class="${className}">${source}</div>` : `<img class="${className}" src="${toDataUrl(source)}" alt="" />`;

/** HTML einer Karte (für eigene Vorschau oder Tests). */
export function linkPreviewCardHtml(card: LinkPreviewCard, theme: LinkPreviewCardTheme): string {
  const font = theme.fontFamily ?? "system-ui, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  const faces = (theme.fonts ?? [])
    .map((f) => `@font-face{font-family:"${f.family}";src:url(${toDataUrl(f.file)});font-weight:${f.weight ?? "100 900"};}`)
    .join("");
  const glow = theme.glow ?? theme.accent;
  const right = card.art ?? (card.image ? media(card.image, card.imageCover ? "cover" : "contain") : "");
  const titleSize = card.title.length > 48 ? 54 : card.title.length > 28 ? 64 : 76;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${LINK_PREVIEW_CARD_WIDTH}px;height:${LINK_PREVIEW_CARD_HEIGHT}px;overflow:hidden}
body{font-family:${font};color:${theme.foreground};background:${theme.background};position:relative}
.bg{position:absolute;inset:0;background:radial-gradient(circle at 78% 50%,${glow}33 0,${glow}10 34%,transparent 62%),radial-gradient(circle at 0% 100%,${theme.accent}1f 0,transparent 45%)}
.grid{position:absolute;inset:0;background-image:linear-gradient(${theme.foreground}0a 1px,transparent 1px),linear-gradient(90deg,${theme.foreground}0a 1px,transparent 1px);background-size:40px 40px}
.text{position:absolute;left:72px;top:64px;bottom:64px;width:${card.art || card.image ? 560 : 1056}px;display:flex;flex-direction:column;justify-content:center;gap:24px}
.brand{display:flex;align-items:center;gap:16px;font-size:28px;font-weight:600;letter-spacing:.02em;color:${theme.accent}}
.brand img,.brand svg{width:48px;height:48px;border-radius:10px}
.brand .logo{width:48px;height:48px}
h1{font-size:${titleSize}px;max-width:100%;line-height:1.05;font-weight:700;letter-spacing:-.02em;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
p{font-size:30px;line-height:1.3;color:${theme.muted};display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.bar{position:absolute;left:0;right:0;bottom:0;height:10px;background:${theme.accent}}
.art{position:absolute;right:0;top:0;width:560px;height:${LINK_PREVIEW_CARD_HEIGHT}px;display:flex;align-items:center;justify-content:center}
.contain{max-width:500px;max-height:540px;width:auto;height:auto;object-fit:contain;filter:drop-shadow(0 24px 40px rgba(0,0,0,.45))}
div.contain{width:500px;height:540px;display:flex;align-items:center;justify-content:center}
div.contain svg{max-width:100%;max-height:100%}
.cover{width:100%;height:100%;object-fit:cover}
</style></head><body><div class="bg"></div><div class="grid"></div>
<div class="text"><div class="brand">${theme.logo ? media(theme.logo, "logo") : ""}<span>${escapeHtml(theme.brand)}</span></div>
<h1 style="font-size:${titleSize}px">${escapeHtml(card.title)}</h1>${card.subtitle ? `<p>${escapeHtml(card.subtitle)}</p>` : ""}</div>
${right ? `<div class="art">${right}</div>` : ""}<div class="bar"></div></body></html>`;
}

/** Titel verkleinern, bis lange Einzelwörter (wie „Weihnachtsquintett“) in die Breite passen. */
const fitTitles = () => {
  const doc = (globalThis as unknown as { document: { querySelectorAll(s: string): Iterable<{ style: { fontSize: string }; scrollWidth: number; clientWidth: number; scrollHeight: number; clientHeight: number }> } }).document;
  for (const h of doc.querySelectorAll("h1")) {
    let size = parseFloat(h.style.fontSize || "0") || 76;
    h.style.fontSize = `${size}px`;
    while (size > 36 && h.scrollWidth > h.clientWidth + 1) {
      size -= 2;
      h.style.fontSize = `${size}px`;
    }
  }
  return true;
};

type Page = {
  setContent(html: string, options?: { waitUntil?: string }): Promise<unknown>;
  evaluate<T>(fn: () => T): Promise<T>;
  screenshot(options: { type: "jpeg" | "png"; quality?: number; clip: { x: number; y: number; width: number; height: number } }): Promise<Uint8Array>;
};
type Browser = { newPage(options: { viewport: { width: number; height: number }; deviceScaleFactor: number }): Promise<Page>; close(): Promise<void> };

/** Karten rendern und als Dateien in `outDir` schreiben; gibt die Pfade mit Größe in kB zurück. */
export async function renderLinkPreviewCards(options: {
  /** `chromium` aus playwright-core (Abhängigkeit der App, nicht des Frameworks). */
  chromium: { launch(options?: { args?: string[]; channel?: string }): Promise<Browser> };
  cards: LinkPreviewCard[];
  theme: LinkPreviewCardTheme;
  outDir: string;
  /** JPEG-Qualität, Standard 84 (Bilder bleiben unter 300 kB, WhatsApp lädt größere oft nicht). */
  quality?: number;
  /** Eigenes HTML je Karte statt des Standardaufbaus. */
  html?: (card: LinkPreviewCard, theme: LinkPreviewCardTheme) => string;
}): Promise<{ file: string; kb: number }[]> {
  const outDir = resolve(options.outDir);
  mkdirSync(outDir, { recursive: true });
  const args = ["--force-color-profile=srgb"];
  // Fehlt das Chromium von Playwright, tut es ein installiertes Chrome oder Edge (kein Download nötig).
  let browser: Browser | null = null;
  for (const channel of [undefined, "chrome", "msedge"]) {
    try {
      browser = await options.chromium.launch(channel ? { args, channel } : { args });
      break;
    } catch (error) {
      if (channel === "msedge") throw error;
    }
  }
  if (!browser) throw new Error("link-preview: kein Browser"); // i18n-ignore: Build-Fehler
  const written: { file: string; kb: number }[] = [];
  try {
    const page = await browser.newPage({ viewport: { width: LINK_PREVIEW_CARD_WIDTH, height: LINK_PREVIEW_CARD_HEIGHT }, deviceScaleFactor: 1 });
    for (const card of options.cards) {
      // Titel passt sich an (Skript in der Seite); dafür erst die Schriften laden, dann noch einmal einpassen.
      await page.setContent((options.html ?? linkPreviewCardHtml)(card, options.theme), { waitUntil: "load" });
      await page.evaluate(() => (globalThis as unknown as { document: { fonts: { ready: Promise<unknown> } } }).document.fonts.ready.then(() => true));
      await page.evaluate(fitTitles);
      const png = card.file.toLowerCase().endsWith(".png");
      const bytes = await page.screenshot({
        type: png ? "png" : "jpeg",
        ...(png ? {} : { quality: options.quality ?? 84 }),
        clip: { x: 0, y: 0, width: LINK_PREVIEW_CARD_WIDTH, height: LINK_PREVIEW_CARD_HEIGHT },
      });
      const file = join(outDir, card.file);
      writeFileSync(file, bytes);
      written.push({ file, kb: Math.round(statSync(file).size / 1024) });
    }
  } finally {
    await browser.close();
  }
  return written;
}
