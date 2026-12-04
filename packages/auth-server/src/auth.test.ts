import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createAesGcmSecretBox } from './secretBox.js';

describe('secret box', () => {
  it('round-trips and refuses a foreign key', () => {
    const box = createAesGcmSecretBox(() => 'material', 'ctx');
    const stored = box.encrypt('JBSWY3DPEHPK3PXP');
    assert.equal(box.decrypt(stored), 'JBSWY3DPEHPK3PXP');
    assert.equal(createAesGcmSecretBox(() => 'other', 'ctx').decrypt(stored), '');
  });

  it('writes enc1: and no longer reads the layout without prefix', () => {
    const box = createAesGcmSecretBox(() => 'material', 'ctx');
    assert.match(box.encrypt('x'), /^enc1:/);
    const legacy = Buffer.from(JSON.stringify({ iv: 'AAAAAAAAAAAAAAAA', tag: 'AAAAAAAAAAAAAAAAAAAAAA==', d: '' })).toString('base64');
    assert.equal(box.decrypt(legacy), '');
  });
});
