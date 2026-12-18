/**
 * Dateityp nach den ersten Bytes („Magic Bytes“), unabhängig von Endung und angegebenem Content-Type. Erkannt werden
 * JPEG, PNG, GIF, WebP, PDF und SVG (Text: optional BOM, XML-Kopf, Kommentare, Doctype, dann `<svg`).
 */
export type SniffedMime = 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' | 'application/pdf' | 'image/svg+xml';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** MIME-Typen, die `sniffImageMime` erkennen kann (für `verifyMagic`). */
export const SNIFFABLE_MIME: ReadonlySet<string> = new Set<SniffedMime>([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'image/svg+xml',
]);

export function sniffImageMime(buf: Buffer): SniffedMime | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png';
  if (buf.length >= 6 && /^GIF8[79]a$/.test(buf.toString('latin1', 0, 6))) return 'image/gif';
  if (buf.length >= 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length >= 5 && buf.toString('latin1', 0, 5) === '%PDF-') return 'application/pdf';
  if (looksLikeSvg(buf)) return 'image/svg+xml';
  return null;
}

function looksLikeSvg(buf: Buffer): boolean {
  let text = buf.toString('utf8', 0, Math.min(buf.length, 4096));
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  // Vorspann ohne Inhalt: XML-Kopf, Kommentare, Doctype, Leerraum.
  for (;;) {
    const trimmed = text.trimStart();
    const skip = /^(<\?xml[^>]*\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>[]*(\[[\s\S]*?\])?\s*>)/i.exec(trimmed);
    if (!skip) {
      text = trimmed;
      break;
    }
    text = trimmed.slice(skip[0].length);
  }
  return /^<svg[\s>/]/i.test(text);
}

/** Ob die ersten Bytes zum angegebenen MIME-Typ passen. Typen, die nicht erkannt werden können, passen immer. */
export function contentMatchesMime(buf: Buffer, mime: string): boolean {
  const m = mime.toLowerCase();
  if (!SNIFFABLE_MIME.has(m)) return true;
  return sniffImageMime(buf) === m;
}
