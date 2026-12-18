import sharp from 'sharp';

export type CompressImageOptions = {
  /** Längste Kante in Pixeln (Standard 2048). */
  maxEdge?: number;
  /** JPEG-Qualität (Standard 80). */
  quality?: number;
};

/**
 * Rasterbild verkleinern (Plenivo: Belege, Rechnungsfotos): nach EXIF drehen, auf `maxEdge` begrenzen (nie
 * vergrößern), als JPEG (mozjpeg) speichern. Metadaten fallen dabei weg. PDF, SVG, GIF und andere Typen bleiben
 * unverändert, ebenso Bilder, die `sharp` nicht lesen kann. Braucht `sharp` (optionale Peer-Abhängigkeit).
 */
export async function compressImage(
  buffer: Buffer,
  mime: string,
  options: CompressImageOptions = {},
): Promise<{ buffer: Buffer; mime: string }> {
  const m = mime.toLowerCase();
  if (!m.startsWith('image/') || m === 'image/svg+xml' || m === 'image/gif') return { buffer, mime: m };
  const maxEdge = options.maxEdge ?? 2048;
  try {
    const out = await sharp(buffer)
      .rotate()
      .resize(maxEdge, maxEdge, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: options.quality ?? 80, mozjpeg: true })
      .toBuffer();
    return { buffer: out, mime: 'image/jpeg' };
  } catch {
    return { buffer, mime: m };
  }
}
