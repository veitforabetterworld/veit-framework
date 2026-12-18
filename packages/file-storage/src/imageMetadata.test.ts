import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { exifOrientation, InvalidImageError, metadataStrippingStorage, stripImageMetadata } from './imageMetadata.js';
import { jpegWithGps, pngWithText, SECRET, webpWithExif } from './testImages.js';

/** Fotos ohne Metadaten (imageMetadata.ts): kein GPS, kein Text, Ausrichtung bleibt. */

const has = (buf: Buffer, text: string) => buf.includes(Buffer.from(text, 'latin1'));

/** Segmente eines JPEG bis zum Scan: Marker und Inhalt. */
function jpegSegments(buf: Buffer): { marker: number; data: Buffer }[] {
  const out: { marker: number; data: Buffer }[] = [];
  let pos = 2;
  while (pos < buf.length && buf[pos] === 0xff && buf[pos + 1] !== 0xda) {
    const length = buf.readUInt16BE(pos + 2);
    out.push({ marker: buf[pos + 1], data: buf.subarray(pos + 4, pos + 2 + length) });
    pos += 2 + length;
  }
  return out;
}

describe('image metadata', () => {
  it('removes EXIF/GPS, XMP, IPTC and comments from JPEG and keeps only the orientation', () => {
    const input = jpegWithGps(6);
    assert.ok(has(input, SECRET));
    const out = stripImageMetadata(input, 'image/jpeg');
    assert.equal(has(out, SECRET), false);
    assert.equal(has(out, 'http://ns.adobe.com'), false);
    const segments = jpegSegments(out);
    assert.deepEqual(
      segments.map((s) => s.marker.toString(16)),
      ['e0', 'e1', 'db', 'c0'],
    );
    const exif = segments[1].data;
    assert.equal(exifOrientation(exif), 6);
    assert.equal(exif.includes(Buffer.from([0x88, 0x25])), false, 'no GPS pointer');
    assert.deepEqual([...out.subarray(-2)], [0xff, 0xd9], 'ends at EOI, appended data dropped');
    assert.ok(out.includes(Buffer.from([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56])), 'scan data unchanged');
    assert.deepEqual(stripImageMetadata(out, 'image/jpeg'), out, 'idempotent');
  });

  it('drops the EXIF segment entirely when the orientation is normal', () => {
    const out = stripImageMetadata(jpegWithGps(1), 'image/jpeg');
    assert.deepEqual(
      jpegSegments(out).map((s) => s.marker.toString(16)),
      ['e0', 'db', 'c0'],
    );
  });

  it('removes text and EXIF chunks from PNG and EXIF/XMP from WebP', () => {
    const png = stripImageMetadata(pngWithText(), 'image/png');
    assert.equal(has(png, SECRET), false);
    assert.equal(has(png, 'tEXt') || has(png, 'eXIf'), false);
    assert.ok(has(png, 'IHDR') && has(png, 'IDAT') && has(png, 'IEND'));

    const webp = stripImageMetadata(webpWithExif(), 'image/webp');
    assert.equal(has(webp, SECRET), false);
    assert.equal(has(webp, 'EXIF') || has(webp, 'XMP '), false);
    assert.equal(webp.readUInt32LE(4), webp.length - 8, 'RIFF size');
    assert.equal(webp[20] & 0x0c, 0, 'VP8X flags cleared');
  });

  it('rejects broken images and leaves other types alone', () => {
    assert.throws(() => stripImageMetadata(Buffer.from('not a jpeg'), 'image/jpeg'), InvalidImageError);
    assert.throws(() => stripImageMetadata(jpegWithGps().subarray(0, 30), 'image/jpeg'), InvalidImageError);
    assert.throws(() => stripImageMetadata(pngWithText().subarray(0, 40), 'image/png'), InvalidImageError);
    const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>");
    assert.equal(stripImageMetadata(svg, 'image/svg+xml'), svg);
  });
});

describe('metadataStrippingStorage', () => {
  it('stores the cleaned image and remembers its size once', async () => {
    const puts = new Map<string, Buffer>();
    const inner = {
      put: async (key: string, body: Buffer) => void puts.set(key, body),
      getStream: async () => {
        throw new Error('unused');
      },
      deleteObject: async () => {},
    };
    const storage = metadataStrippingStorage(inner);
    await storage.put('uploads/a.jpg', jpegWithGps(), 'image/jpeg');
    assert.equal(has(puts.get('uploads/a.jpg')!, SECRET), false);
    assert.equal(storage.takeStoredSize('uploads/a.jpg'), puts.get('uploads/a.jpg')!.length);
    assert.equal(storage.takeStoredSize('uploads/a.jpg'), undefined);
    await assert.rejects(storage.put('uploads/b.png', Buffer.from('nope'), 'image/png'), InvalidImageError);
    assert.equal(puts.has('uploads/b.png'), false);
  });
});
