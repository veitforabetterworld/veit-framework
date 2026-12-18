import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/** `sharp` ist optional; ohne installierbares Paket wird der Test übersprungen. */
const sharp = await import('sharp').then((m) => m.default).catch(() => null);
const { compressImage } = sharp ? await import('./image.js') : { compressImage: null };

describe('compressImage', { skip: sharp ? false : 'sharp not installed' }, () => {
  it('rotates, limits the longest edge and stores JPEG', async () => {
    const png = await sharp!({ create: { width: 3000, height: 1000, channels: 3, background: '#3366cc' } })
      .png()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const out = await compressImage!(png, 'image/png');
    assert.equal(out.mime, 'image/jpeg');
    const meta = await sharp!(out.buffer).metadata();
    assert.equal(meta.format, 'jpeg');
    assert.deepEqual([meta.width, meta.height], [683, 2048], 'rotated by EXIF and limited to 2048');
    const small = await compressImage!(png, 'image/png', { maxEdge: 300, quality: 50 });
    assert.equal(Math.max((await sharp!(small.buffer).metadata()).width!, (await sharp!(small.buffer).metadata()).height!), 300);
  });

  it('leaves PDF, SVG, GIF and unreadable images alone', async () => {
    const pdf = Buffer.from('%PDF-1.7');
    assert.deepEqual(await compressImage!(pdf, 'application/pdf'), { buffer: pdf, mime: 'application/pdf' });
    const svg = Buffer.from('<svg/>');
    assert.equal((await compressImage!(svg, 'image/svg+xml')).buffer, svg);
    const broken = Buffer.from('not a jpeg');
    assert.deepEqual(await compressImage!(broken, 'IMAGE/JPEG'), { buffer: broken, mime: 'image/jpeg' });
  });
});
