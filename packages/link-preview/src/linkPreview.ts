/**
 * Linkvorschau einer Single-Page-App: welche Seite welchen Titel, welche Beschreibung und welches Bild in WhatsApp,
 * Facebook, Signal, Telegram, Slack usw. zeigt. Die App beschreibt ihre Seiten zur Build-Zeit in einem Manifest (Texte
 * aus ihren Sprachkatalogen, Bilder unter public/), das Vite-Plugin legt es als `link-preview.json` neben index.html.
 * Der Server (./server) setzt die Tags je URL in index.html ein; Seiten mit Parameter (`/mundstuecke/:id`) füllen
 * Platzhalter `{name}` über einen Resolver der App.
 */

/** Text je Sprache (Schlüssel wie in den Katalogen der App: de, en, …). */
export type LinkPreviewText = Record<string, string>;

export type LinkPreviewImage = {
  /** Absolut oder relativ zur Origin (`/og/start.jpg`). Empfohlen: JPEG oder PNG, 1200×630, unter 600 kB. */
  url: string;
  width?: number;
  height?: number;
  /** MIME-Typ; fehlt er, folgt er aus der Endung. */
  type?: string;
  alt?: LinkPreviewText;
};

export type LinkPreviewPage = {
  /** Pfad (`/weihnachten`) oder Muster mit Parametern (`/mundstuecke/:id`). */
  path: string;
  title: LinkPreviewText;
  description: LinkPreviewText;
  image?: LinkPreviewImage;
  /** og:type, Standard `website`. */
  type?: string;
  /** Muster: Name des Resolvers auf dem Server, der die Platzhalter füllt. Ohne Resolver gilt `fallback`. */
  resolve?: string;
  /** Alternativtext, wenn der Resolver ein eigenes Bild ohne `alt` liefert (z. B. „Vorschau der Lampe „{name}““). */
  resolvedImageAlt?: LinkPreviewText;
};

export type LinkPreviewManifest = {
  version: 1;
  /** Öffentliche Origin ohne Schrägstrich am Ende; der Server darf sie überschreiben. */
  origin: string;
  siteName: LinkPreviewText;
  /** Sprache der App → og:locale (`{ de: "de_DE", en: "en_US" }`); die erste ist der Standard. */
  locales: Record<string, string>;
  pages: LinkPreviewPage[];
  /** Pfad der Seite, deren Vorschau für alle übrigen Pfade gilt (meist `/`). */
  fallback: string;
  /** Twitter-Konto der Seite (`@name`), optional. */
  twitterSite?: string;
};

/** Ergebnis eines Resolvers: Werte für die Platzhalter, optional eigenes Bild. `null`: unbekannt oder nicht öffentlich. */
export type LinkPreviewResolved = { values: Record<string, string>; image?: LinkPreviewImage } | null;

export type LinkPreviewResolver = (params: Record<string, string>, context: { lang: string }) => LinkPreviewResolved | Promise<LinkPreviewResolved>;

/** Fertige Vorschau einer URL in einer Sprache. */
export type LinkPreview = {
  title: string;
  description: string;
  /** Absolute URL der Seite (og:url); ohne sie nimmt der Crawler die abgerufene URL. */
  url?: string;
  image?: { url: string; width?: number; height?: number; type?: string; alt?: string };
  type: string;
  siteName: string;
  lang: string;
  locale: string;
  alternateLocales: string[];
  twitterSite?: string;
};

const IMAGE_TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** Leerraum zusammenfassen und auf `max` Zeichen kürzen (mit …). */
export function clampText(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.–-]+$/, "")}…`;
}

/** `{name}` aus `values`; unbekannte Platzhalter bleiben stehen. */
export function fillTemplate(text: string, values: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? values[key] : all));
}

/** Relative URL gegen die Origin auflösen. */
export function absoluteUrl(origin: string, url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${origin.replace(/\/+$/, "")}/${url.replace(/^\/+/, "")}`;
}

/** Pfad gegen ein Muster (`/mundstuecke/:id`); Parameter oder null. Ein Schrägstrich am Ende zählt nicht. */
export function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const norm = (p: string) => (p.length > 1 ? p.replace(/\/+$/, "") : p);
  const a = norm(pattern).split("/");
  const b = norm(pathname).split("/");
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(":")) {
      if (!b[i]) return null;
      try {
        params[a[i].slice(1)] = decodeURIComponent(b[i]);
      } catch {
        return null;
      }
    } else if (a[i] !== b[i]) return null;
  }
  return params;
}

const languages = (manifest: LinkPreviewManifest) => Object.keys(manifest.locales);

/**
 * Sprache der Vorschau: `?lang=en` vor Accept-Language vor der ersten Sprache des Manifests. Crawler schicken selten
 * Accept-Language; dann gilt die Hauptsprache der Seite.
 */
export function pickLanguage(manifest: LinkPreviewManifest, options: { query?: string | null; acceptLanguage?: string | null } = {}): string {
  const known = languages(manifest);
  const fromQuery = new URLSearchParams(options.query ?? "").get("lang")?.toLowerCase().split("-")[0];
  if (fromQuery && known.includes(fromQuery)) return fromQuery;
  const ranked = (options.acceptLanguage ?? "")
    .split(",")
    .map((part, index) => {
      const [tag, ...rest] = part.trim().split(";");
      const q = Number(rest.find((r) => r.trim().startsWith("q="))?.trim().slice(2) ?? 1);
      return { lang: tag.toLowerCase().split("-")[0], q: Number.isFinite(q) ? q : 0, index };
    })
    .filter((entry) => entry.lang && entry.q > 0)
    .sort((x, y) => y.q - x.q || x.index - y.index);
  return ranked.find((entry) => known.includes(entry.lang))?.lang ?? known[0];
}

const pick = (text: LinkPreviewText | undefined, lang: string, fallback: string) => (text ? (text[lang] ?? text[fallback] ?? Object.values(text)[0] ?? "") : "");

function imageOf(image: LinkPreviewImage | undefined, origin: string, lang: string, fallbackLang: string, values: Record<string, string>): LinkPreview["image"] {
  if (!image) return undefined;
  const ext = /\.([a-z0-9]+)(?:[?#]|$)/i.exec(image.url)?.[1]?.toLowerCase() ?? "";
  const alt = fillTemplate(pick(image.alt, lang, fallbackLang), values);
  return {
    url: absoluteUrl(origin, image.url),
    ...(image.width ? { width: image.width } : {}),
    ...(image.height ? { height: image.height } : {}),
    ...(image.type || IMAGE_TYPES[ext] ? { type: image.type ?? IMAGE_TYPES[ext] } : {}),
    ...(alt ? { alt } : {}),
  };
}

/** Vorschau einer Seite des Manifests, Platzhalter mit `values` gefüllt. */
export function previewOfPage(
  manifest: LinkPreviewManifest,
  page: LinkPreviewPage,
  options: { lang: string; origin?: string; url?: string; values?: Record<string, string>; image?: LinkPreviewImage },
): LinkPreview {
  const origin = (options.origin || manifest.origin).replace(/\/+$/, "");
  const fallbackLang = languages(manifest)[0];
  const { lang } = options;
  const values = options.values ?? {};
  const text = (t: LinkPreviewText) => fillTemplate(pick(t, lang, fallbackLang), values);
  return {
    title: clampText(text(page.title), 120),
    description: clampText(text(page.description), 300),
    ...(options.url ? { url: absoluteUrl(origin, options.url) } : {}),
    image: imageOf(options.image ? { alt: page.resolvedImageAlt, ...options.image } : page.image, origin, lang, fallbackLang, values),
    type: page.type ?? "website",
    siteName: pick(manifest.siteName, lang, fallbackLang),
    lang,
    locale: manifest.locales[lang] ?? lang,
    alternateLocales: Object.entries(manifest.locales)
      .filter(([key]) => key !== lang)
      .map(([, value]) => value),
    ...(manifest.twitterSite ? { twitterSite: manifest.twitterSite } : {}),
  };
}

/** Seite für einen Pfad: zuerst feste Pfade, dann Muster. */
export function findPage(manifest: LinkPreviewManifest, pathname: string): { page: LinkPreviewPage; params: Record<string, string> } | null {
  const fixed = manifest.pages.filter((p) => !p.path.includes(":"));
  const patterns = manifest.pages.filter((p) => p.path.includes(":"));
  for (const page of [...fixed, ...patterns]) {
    const params = matchPath(page.path, pathname);
    if (params) return { page, params };
  }
  return null;
}

export function fallbackPage(manifest: LinkPreviewManifest): LinkPreviewPage {
  const page = manifest.pages.find((p) => p.path === manifest.fallback) ?? manifest.pages[0];
  if (!page) throw new Error("link-preview: Manifest ohne Seiten"); // i18n-ignore: Konfigurationsfehler
  return page;
}

/**
 * Vorschau für eine URL (`/mundstuecke/abc?lang=en`). Unbekannte Pfade, Muster ohne Resolver und Resolver mit `null`
 * bekommen die Vorschau von `fallback` (og:url dann ohne den unbekannten Pfad, damit nichts Falsches verlinkt wird).
 */
export async function resolveLinkPreview(
  manifest: LinkPreviewManifest,
  url: string,
  options: { origin?: string; acceptLanguage?: string | null; resolvers?: Record<string, LinkPreviewResolver> } = {},
): Promise<LinkPreview> {
  const [rawPath, query = ""] = url.split("?", 2);
  const pathname = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  const lang = pickLanguage(manifest, { query, acceptLanguage: options.acceptLanguage });
  const base = { lang, origin: options.origin };
  const found = findPage(manifest, pathname);
  if (found && !found.page.resolve) return previewOfPage(manifest, found.page, { ...base, url: pathname });
  if (found?.page.resolve) {
    const resolver = options.resolvers?.[found.page.resolve];
    const resolved = resolver ? await resolver(found.params, { lang }) : null;
    if (resolved) return previewOfPage(manifest, found.page, { ...base, url: pathname, values: resolved.values, image: resolved.image });
  }
  const fallback = fallbackPage(manifest);
  return previewOfPage(manifest, fallback, { ...base, url: fallback.path });
}

/** Meta-Tags der Vorschau (Open Graph, Twitter Card), ohne <title>. */
export function linkPreviewTags(preview: LinkPreview): string {
  const tags: [string, string, string][] = [];
  const og = (property: string, content: string | number | undefined) => content !== undefined && content !== "" && tags.push(["property", property, String(content)]);
  const tw = (name: string, content: string | undefined) => content && tags.push(["name", name, content]);
  tags.push(["name", "description", preview.description]);
  og("og:type", preview.type);
  og("og:site_name", preview.siteName);
  og("og:title", preview.title);
  og("og:description", preview.description);
  og("og:url", preview.url);
  og("og:locale", preview.locale);
  for (const alt of preview.alternateLocales) og("og:locale:alternate", alt);
  if (preview.image) {
    og("og:image", preview.image.url);
    if (preview.image.url.startsWith("https://")) og("og:image:secure_url", preview.image.url);
    og("og:image:type", preview.image.type);
    og("og:image:width", preview.image.width);
    og("og:image:height", preview.image.height);
    og("og:image:alt", preview.image.alt);
  }
  tw("twitter:card", preview.image ? "summary_large_image" : "summary");
  tw("twitter:site", preview.twitterSite);
  tw("twitter:title", preview.title);
  tw("twitter:description", preview.description);
  tw("twitter:image", preview.image?.url);
  tw("twitter:image:alt", preview.image?.alt);
  return tags.map(([attr, key, content]) => `<meta ${attr}="${escapeHtml(key)}" content="${escapeHtml(content)}" />`).join("\n    ");
}

/** Titel des Dokuments: „Seite – App“, außer die Seite heißt schon wie die App. */
export function documentTitle(preview: LinkPreview): string {
  return preview.title.includes(preview.siteName) ? preview.title : `${preview.title} – ${preview.siteName}`;
}

const BLOCK_RE = /[ \t]*<!-- veit-link-preview -->[\s\S]*?<!-- \/veit-link-preview -->\s*/g;
const DESCRIPTION_RE = /[ \t]*<meta\b[^>]*\bname=["']description["'][^>]*>\s*/gi;
const TITLE_RE = /<title>[\s\S]*?<\/title>/i;

/**
 * Vorschau in index.html einsetzen: <html lang>, <title>, Beschreibung und der Block der Meta-Tags (zwischen
 * `<!-- veit-link-preview -->`-Markern, ein vorhandener Block wird ersetzt). Idempotent.
 */
export function applyLinkPreview(html: string, preview: LinkPreview): string {
  const block = `<!-- veit-link-preview -->\n    ${linkPreviewTags(preview)}\n    <!-- /veit-link-preview -->`;
  let out = html.replace(BLOCK_RE, "").replace(DESCRIPTION_RE, "");
  out = out.replace(/<html\b([^>]*?)\blang=["'][^"']*["']/i, `<html$1lang="${escapeHtml(preview.lang)}"`);
  const title = `<title>${escapeHtml(documentTitle(preview))}</title>`;
  out = TITLE_RE.test(out) ? out.replace(TITLE_RE, () => title) : out.replace(/\s*<\/head>/i, (end) => `\n    ${title}${end}`);
  return out.replace(/\s*<\/head>/i, () => `\n    ${block}\n  </head>`);
}
