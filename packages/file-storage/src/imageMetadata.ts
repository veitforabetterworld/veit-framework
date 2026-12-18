import type { FileStorage } from './index.js';

/**
 * Metadaten aus hochgeladenen Fotos entfernen (Datenschutz): Handyfotos tragen in EXIF/XMP/IPTC u. a. GPS-Position,
 * Aufnahmezeit, Kamera und Seriennummern. Ohne Neukodierung und ohne Abhängigkeit, nur die Container werden umgebaut:
 *
 * - JPEG: APP1 (EXIF, XMP), APP3–APP13 und APP15 (u. a. IPTC/Photoshop), APP2 außer ICC-Profil (MPF samt
 *   angehängten Zusatzbildern) und Kommentare fallen weg; JFIF (APP0), ICC-Profil und Adobe (APP14) bleiben, weil sie
 *   die Darstellung bestimmen. Die Ausrichtung (EXIF-Orientation) bleibt als minimales EXIF ohne weitere Angaben
 *   erhalten, sonst stünden Hochkant-Fotos quer. Alles nach dem Bildende (EOI) fällt weg.
 * - PNG: Chunks eXIf, tEXt, zTXt, iTXt und tIME fallen weg, alles nach IEND ebenso.
 * - WebP: Chunks EXIF und „XMP “ fallen weg, die Flags in VP8X werden angepasst.
 *
 * GIF und SVG (Katalogbilder) bleiben, wie sie sind. Ein Bild, dessen Aufbau nicht zum MIME-Typ passt, wird
 * abgelehnt (`InvalidImageError`), damit nichts Ungeprüftes gespeichert wird.
 */

export class InvalidImageError extends Error {
  readonly mime: string;
  constructor(mime: string) {
    super(`invalid ${mime}`);
    this.name = 'InvalidImageError';
    this.mime = mime;
  }
}

/** Ob `stripImageMetadata` den Typ bereinigt. */
export function stripsMetadata(mime: string): boolean {
  return mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp';
}

/** Das Bild ohne Metadaten; andere Typen unverändert. Wirft `InvalidImageError` bei kaputtem Aufbau. */
export function stripImageMetadata(buffer: Buffer, mime: string): Buffer {
  switch (mime.toLowerCase()) {
    case 'image/jpeg':
      return stripJpeg(buffer);
    case 'image/png':
      return stripPng(buffer);
    case 'image/webp':
      return stripWebp(buffer);
    default:
      return buffer;
  }
}

// ---------------------------------------------------------------------------------------------------------- JPEG

const ascii = (buf: Buffer, start: number, text: string) => buf.length >= start + text.length && buf.toString('latin1', start, start + text.length) === text;

/** EXIF-Orientation (1–8) aus dem Inhalt eines APP1-Segments („Exif\0\0“ + TIFF), sonst null. */
export function exifOrientation(app1: Buffer): number | null {
  if (!ascii(app1, 0, 'Exif\0\0')) return null;
  const tiff = app1.subarray(6);
  if (tiff.length < 8) return null;
  const order = tiff.toString('latin1', 0, 2);
  if (order !== 'II' && order !== 'MM') return null;
  const le = order === 'II';
  const u16 = (at: number) => (le ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const u32 = (at: number) => (le ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at));
  const ifd = u32(4);
  if (ifd + 2 > tiff.length) return null;
  const count = u16(ifd);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > tiff.length) return null;
    if (u16(entry) === 0x0112) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

/** APP1-Segment, das nur die Ausrichtung enthält. */
function orientationSegment(orientation: number): Buffer {
  const tiff = Buffer.alloc(26);
  tiff.write('MM', 0, 'latin1');
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4);
  tiff.writeUInt16BE(1, 8); // ein Eintrag
  tiff.writeUInt16BE(0x0112, 10); // Orientation
  tiff.writeUInt16BE(3, 12); // SHORT
  tiff.writeUInt32BE(1, 14);
  tiff.writeUInt16BE(orientation, 18);
  tiff.writeUInt32BE(0, 22); // kein weiteres IFD
  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

function keepJpegSegment(marker: number, data: Buffer): boolean {
  if (marker === 0xfe) return false; // Kommentar
  if (marker < 0xe0 || marker > 0xef) return true; // keine APPn: Tabellen, Frame, Scan …
  if (marker === 0xe0 || marker === 0xee) return true; // JFIF, Adobe
  if (marker === 0xe2) return ascii(data, 0, 'ICC_PROFILE\0');
  return false;
}

function stripJpeg(buf: Buffer): Buffer {
  const fail = () => new InvalidImageError('image/jpeg');
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) throw fail();
  const parts: Buffer[] = [buf.subarray(0, 2)];
  let orientation: number | null = null;
  let insertAt = 1; // nach SOI bzw. nach JFIF
  let pos = 2;
  for (;;) {
    if (pos + 1 >= buf.length || buf[pos] !== 0xff) throw fail();
    while (pos + 1 < buf.length && buf[pos + 1] === 0xff) pos++; // Füllbytes
    if (pos + 1 >= buf.length) throw fail();
    const marker = buf[pos + 1];
    if (marker === 0xd9) {
      parts.push(Buffer.from([0xff, 0xd9]));
      break;
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      parts.push(buf.subarray(pos, pos + 2));
      pos += 2;
      continue;
    }
    if (pos + 4 > buf.length) throw fail();
    const length = buf.readUInt16BE(pos + 2);
    const end = pos + 2 + length;
    if (length < 2 || end > buf.length) throw fail();
    const data = buf.subarray(pos + 4, end);
    if (marker === 0xe1) orientation ??= exifOrientation(data);
    if (keepJpegSegment(marker, data)) {
      parts.push(buf.subarray(pos, end));
      if (marker === 0xe0 && parts.length === 2) insertAt = 2;
    }
    pos = end;
    if (marker === 0xda) {
      // Bilddaten bis zum nächsten Marker (progressive JPEGs haben mehrere Scans mit Tabellen dazwischen).
      const start = pos;
      while (pos < buf.length) {
        if (buf[pos] === 0xff && pos + 1 < buf.length) {
          const next = buf[pos + 1];
          if (next === 0x00 || (next >= 0xd0 && next <= 0xd7) || next === 0xff) {
            pos += next === 0xff ? 1 : 2;
            continue;
          }
          break;
        }
        pos++;
      }
      parts.push(buf.subarray(start, Math.min(pos, buf.length)));
      if (pos + 1 >= buf.length) {
        // Abgeschnittenes Bild: wie Browser bis hierher anzeigen, Ende ergänzen.
        parts.push(Buffer.from([0xff, 0xd9]));
        break;
      }
    }
  }
  if (orientation != null && orientation !== 1) parts.splice(insertAt, 0, orientationSegment(orientation));
  return Buffer.concat(parts);
}

// ---------------------------------------------------------------------------------------------------------- PNG

const PNG_SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');
const PNG_DROP = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

function stripPng(buf: Buffer): Buffer {
  const fail = () => new InvalidImageError('image/png');
  if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) throw fail();
  const parts: Buffer[] = [buf.subarray(0, 8)];
  let pos = 8;
  while (pos < buf.length) {
    if (pos + 12 > buf.length) throw fail();
    const length = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const end = pos + 12 + length;
    if (end > buf.length) throw fail();
    if (!PNG_DROP.has(type)) parts.push(buf.subarray(pos, end));
    pos = end;
    if (type === 'IEND') break;
  }
  return Buffer.concat(parts);
}

// ---------------------------------------------------------------------------------------------------------- WebP

const WEBP_DROP = new Set(['EXIF', 'XMP ']);

function stripWebp(buf: Buffer): Buffer {
  const fail = () => new InvalidImageError('image/webp');
  if (buf.length < 12 || !ascii(buf, 0, 'RIFF') || !ascii(buf, 8, 'WEBP')) throw fail();
  const riffEnd = 8 + buf.readUInt32LE(4);
  if (riffEnd > buf.length) throw fail();
  const parts: Buffer[] = [];
  let pos = 12;
  while (pos < riffEnd) {
    if (pos + 8 > riffEnd) throw fail();
    const fourcc = buf.toString('latin1', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    const end = pos + 8 + size + (size % 2);
    if (end > riffEnd) throw fail();
    if (!WEBP_DROP.has(fourcc)) {
      const chunk = Buffer.from(buf.subarray(pos, end));
      // VP8X-Flags: Bit 3 EXIF, Bit 2 XMP.
      if (fourcc === 'VP8X' && size >= 1) chunk[8] &= ~(0x08 | 0x04);
      parts.push(chunk);
    }
    pos = end;
  }
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(4 + parts.reduce((n, p) => n + p.length, 0), 4);
  head.write('WEBP', 8, 'latin1');
  return Buffer.concat([head, ...parts]);
}

// ---------------------------------------------------------------------------------------------------------- Speicher

/**
 * Dateispeicher, der Fotos vor dem Schreiben bereinigt; ein kaputtes Bild lehnt er mit `InvalidImageError` ab (die
 * Routen aus `/fastify` antworten darauf 415 `invalid_file`). Die bereinigte Größe merkt er sich je Schlüssel,
 * `takeStoredSize` liefert sie einmal für die Zeile des Dienstes. Mit `registerFastifyFileRoutes` geht es einfacher über
 * `transform: stripImageMetadata`; dort bekommt `saveFile` die gespeicherte Größe direkt.
 */
export function metadataStrippingStorage(inner: FileStorage): FileStorage & { takeStoredSize(key: string): number | undefined } {
  const sizes = new Map<string, number>();
  return {
    async put(key, body, contentType) {
      const clean = stripImageMetadata(body, contentType);
      if (stripsMetadata(contentType.toLowerCase())) sizes.set(key, clean.length);
      await inner.put(key, clean, contentType);
    },
    getStream: (key) => inner.getStream(key),
    ...(inner.list ? { list: (prefix: string) => inner.list!(prefix) } : {}),
    ...(inner.stat ? { stat: (key: string) => inner.stat!(key) } : {}),
    deleteObject: async (key) => {
      sizes.delete(key);
      await inner.deleteObject(key);
    },
    takeStoredSize(key) {
      const size = sizes.get(key);
      sizes.delete(key);
      return size;
    },
  };
}
